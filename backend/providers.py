"""Text-only requests. Monetary amounts are integer microeuros including margin."""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

CAP = 5_000_000
OUTPUT = 4096
MAX_BYTES = 100_000
DEFAULT_GEMINI_FALLBACKS = ("gemini-3.1-flash-lite","gemini-2.5-flash-lite",
                            "gemini-3.5-flash-lite","gemini-3.8-flash")
# Tope de intentos por solicitud: configurable (p. ej. GEMINI_MAX_ATTEMPTS=2
# durante validaciones) para no agotar la cuota diaria ante tormentas de 503;
# cada intento consume el contador diario aunque falle por disponibilidad.
GEMINI_MAX_ATTEMPTS = max(1, min(4, int(os.getenv("GEMINI_MAX_ATTEMPTS") or "4")))


class ProviderNotice(ValueError):
    """Only predetermined messages suitable for display in the application."""


def log_event(message):
    print("[ludomundo-proveedor] " + message, file=sys.stderr, flush=True)


def safe_detail(text, key, limit=400):
    # Los detalles de error pueden llegar como objetos (p. ej. la razón de un
    # TimeoutError); se tratan como texto para nunca enmascarar el aviso real.
    text = str(text)
    if key:
        text = text.replace(key, "[redactado]")
    return " ".join(text.split())[:limit]


def attributed(result, provider, reason=None):
    if not isinstance(result, dict):
        raise ProviderNotice("Respuesta de IA no válida.")
    return dict(result, providerUsed=provider, fallbackReason=reason)


def tariff():
    env = os.environ
    model = env.get("OPENAI_MODEL", "")
    if (env.get("OPENAI_ENABLED") != "yes" or not env.get("OPENAI_API_KEY")
            or not re.fullmatch(r"gpt-[a-zA-Z0-9._-]+", model)
            or env.get("VERIFIED_PRICE_MODEL") != model
            or env.get("VERIFIED_PRICE_UTC") != datetime.now(timezone.utc).date().isoformat()
            or env.get("DEDICATED_HARD_CAP_CONFIRMED") != "yes"):
        raise ProviderNotice("GPT bloqueado. Faltan autorización o límites de coste verificables.")
    # Upper bounds for this pinned model, including uncached input and reasoning.
    context, incoming, outgoing, factor = (int(env.get(k, "0")) for k in (
        "MODEL_CONTEXT_LIMIT", "MAX_USD_CENTS_PER_M_INPUT",
        "MAX_USD_CENTS_PER_M_OUTPUT", "EUR_PER_USD_TAX_MARGIN_PERCENT"))
    if not 8192 <= context <= 2_000_000 or min(incoming, outgoing) <= 0 or factor < 150:
        raise ProviderNotice("Tarifa o margen no verificables.")
    return model, context, incoming, outgoing, factor


def estimate(rates, inputs, outputs):
    _, _, incoming, outgoing, factor = rates
    return ((incoming*inputs + outgoing*outputs)*factor + 9999)//10000


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS gemini_quota(
        day date PRIMARY KEY, attempts integer NOT NULL,
        input_tokens bigint NOT NULL DEFAULT 0, output_tokens bigint NOT NULL DEFAULT 0)""")
    db.execute("""ALTER TABLE gemini_quota ADD COLUMN IF NOT EXISTS completed integer NOT NULL DEFAULT 0""")
    db.execute("""ALTER TABLE gemini_quota ADD COLUMN IF NOT EXISTS provider_errors integer NOT NULL DEFAULT 0""")
    db.execute("""CREATE TABLE IF NOT EXISTS ai_usage(
        id bigserial PRIMARY KEY, started timestamptz NOT NULL DEFAULT now(),
        model text NOT NULL, reserved bigint NOT NULL, charged bigint,
        input_tokens bigint, output_tokens bigint, settled_at timestamptz)""")
    db.execute("ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS settled_at timestamptz")


def usage(db):
    # Keep unresolved calls reserved even across UTC month boundaries.
    return db.execute("""SELECT coalesce(sum(coalesce(charged,reserved)),0)::bigint,
        coalesce(sum(input_tokens),0)::bigint,coalesce(sum(output_tokens),0)::bigint,
        count(*) FILTER(WHERE charged IS NULL),
        coalesce(sum(reserved) FILTER(WHERE charged IS NULL),0)::bigint
        FROM ai_usage WHERE charged IS NULL OR greatest(started,settled_at) >=
        date_trunc('month',statement_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'""").fetchone()


def database():
    import psycopg
    return psycopg.connect()


def gemini_limit():
    if os.getenv("GEMINI_UNBILLED_PROJECT") != "yes":
        return 0
    return max(0, int(os.getenv("GEMINI_DAILY_REQUESTS") or 0))


def reserve_free():
    limit = gemini_limit()
    if not limit:
        return None
    with database() as db:
        return db.execute("""INSERT INTO gemini_quota(day,attempts)
            VALUES((now() AT TIME ZONE 'America/Los_Angeles')::date,1)
            ON CONFLICT(day) DO UPDATE SET attempts=gemini_quota.attempts+1
            WHERE gemini_quota.attempts < %s RETURNING day""",(limit,)).fetchone()


def log_free(day,result):
    meta=result.get("usageMetadata",{})
    keys = ("promptTokenCount", "candidatesTokenCount", "thoughtsTokenCount")
    if not isinstance(meta, dict) or any(type(meta.get(k, 0)) is not int or
                                         not 0 <= meta.get(k, 0) <= 100_000_000 for k in keys):
        raise ProviderNotice("Gemini devolvió datos de consumo no válidos.")
    inputs=meta.get("promptTokenCount",0)
    outputs=meta.get("candidatesTokenCount",0)+meta.get("thoughtsTokenCount",0)
    with database() as db:
        db.execute("""UPDATE gemini_quota SET input_tokens=input_tokens+%s,
                   output_tokens=output_tokens+%s,completed=completed+1 WHERE day=%s""",(inputs,outputs,day))


def log_provider_error(day):
    if not day:
        return
    try:
        with database() as db:
            db.execute("""UPDATE gemini_quota SET provider_errors=provider_errors+1 WHERE day=%s""",(day,))
    except Exception:
        # A metrics update must never hide the provider response or error.
        log_event("No se pudo registrar el error del proveedor en la cuota local.")


def gemini_models(primary):
    fallbacks=(os.getenv("GEMINI_FALLBACK_MODELS") or "").strip() or ",".join(DEFAULT_GEMINI_FALLBACKS)
    models=[primary]
    for item in fallbacks.split(","):
        item=item.strip()
        if re.fullmatch(r"[a-zA-Z0-9._-]+", item) and item not in models:
            models.append(item)
    return models[:6]


def status():
    with database() as db:
        amount, inputs, outputs, pending, held = usage(db)
        free=db.execute("""SELECT attempts,input_tokens,output_tokens,completed,provider_errors FROM gemini_quota
            WHERE day=(now() AT TIME ZONE 'America/Los_Angeles')::date""").fetchone() or (0,0,0,0,0)
    try:
        rates = tariff()
        maximum = estimate(rates, rates[1], OUTPUT)
    except ValueError:
        maximum = None
    if pending:
        reason = "pending"
    elif os.getenv("OPENAI_ENABLED") != "yes":
        reason = "disabled"
    elif maximum is None:
        reason = "unverified"
    elif maximum + amount > CAP:
        reason = "insufficient"
    else:
        reason = None
    return dict(heldMicroEUR=held, accountedMicroEUR=amount-held,
                remainingMicroEUR=max(0,CAP-amount), blockedReason=reason,
                geminiAttempts=free[0],geminiLimit=gemini_limit(),geminiTokens=free[1]+free[2],
                geminiCompleted=free[3],geminiProviderErrors=free[4],microEUR=amount, maximum=maximum, inputTokens=inputs,
                outputTokens=outputs, pending=pending, cap=CAP)


def reserve(rates):
    maximum = estimate(rates, rates[1], OUTPUT)
    with database() as db:
        db.execute("LOCK TABLE ai_usage IN SHARE ROW EXCLUSIVE MODE")
        if tariff() != rates:
            raise ProviderNotice("Tarifa modificada durante la espera.")
        amount, _, _, pending, _ = usage(db)
        if pending or maximum + amount > CAP:
            raise ProviderNotice("GPT bloqueado por reserva pendiente o presupuesto insuficiente.")
        return db.execute("INSERT INTO ai_usage(model,reserved,started) VALUES(%s,%s,clock_timestamp()) RETURNING id",
                          (rates[0], maximum)).fetchone()[0]


def parse_text(result, provider, video=False):
    # A refused, partial or malformed response never triggers a second provider.
    try:
        if provider == "gemini":
            candidate = result["candidates"][0]
            if candidate.get("finishReason", "STOP") != "STOP":
                raise ProviderNotice("Gemini no completó la propuesta. Revisa la petición o reduce su tamaño.")
            parts = candidate["content"]["parts"]
            text = "".join(part.get("text", "") for part in parts if not part.get("thought"))
        else:
            choice = result["choices"][0]
            if choice.get("finish_reason", "stop") != "stop" or choice["message"].get("refusal"):
                raise ProviderNotice("GPT no completó la propuesta. Consulta el consumo antes de volver a intentarlo.")
            text = choice["message"]["content"]
        if video and provider == "gemini":
            if not text.strip():
                raise ProviderNotice("Gemini devolvió una respuesta de vídeo sin texto.")
            fenced = re.fullmatch(r"\s*```(?:json)?\s*(.*?)\s*```\s*", text, re.S | re.I)
            try:
                doc = json.loads(fenced[1] if fenced else text)
            except json.JSONDecodeError as err:
                raise ProviderNotice(f"Gemini devolvió JSON de vídeo ilegible en la posición {err.pos}.") from None
            if isinstance(doc, list) and len(doc)==1:
                doc = doc[0]
            if not isinstance(doc, dict):
                raise ProviderNotice("Gemini devolvió una estructura de vídeo distinta de un objeto.")
            if "game" not in doc:
                candidates = [doc[k] for k in ("juego", "ficha") if k in doc]
                if "title" in doc or "description" in doc:
                    candidates.append({k: v for k, v in doc.items()
                                       if k not in ("plan", "pedagogical", "reply")})
                if len(candidates) != 1 or not isinstance(candidates[0], dict) or not all(
                    isinstance(candidates[0].get(k), str) and candidates[0][k].strip()
                    for k in ("title", "description")
                ):
                    raise ProviderNotice("Falta game en la respuesta de vídeo y no hay una ficha inequívoca.")
                doc["game"] = candidates[0]
            if not isinstance(doc["game"], dict):
                raise ProviderNotice("El campo game del vídeo tiene un formato incorrecto.")
            if not doc["game"]:
                raise ProviderNotice("El campo game del vídeo está vacío.")
            if not isinstance(doc.get("reply"), str) or not doc["reply"].strip():
                doc["reply"] = "Resumen textual no disponible. Revisa la ficha y la secuencia."
            return doc
        document = json.loads(text)
        if not isinstance(document, dict) or not isinstance(document.get("reply"), str):
            raise TypeError
        return document
    except (AttributeError, IndexError, KeyError, TypeError, json.JSONDecodeError):
        if video and provider == "gemini":
            raise ProviderNotice("Gemini no devolvió contenido de vídeo procesable. Revisa el estado de la respuesta.") from None
        name = "Gemini" if provider == "gemini" else "GPT"
        raise ProviderNotice(name + " no devolvió una respuesta válida. No se guardó ninguna propuesta.") from None


def gpt(system, content):
    rates = tariff()
    if len((system+content).encode()) > min(MAX_BYTES, rates[1]-OUTPUT-512):
        raise ProviderNotice("Entrada demasiado larga.")
    body = dict(model=rates[0], store=False, max_completion_tokens=OUTPUT,
                response_format={"type":"json_object"},
                messages=[dict(role="system", content=system), dict(role="user", content=content)])
    request = urllib.request.Request("https://api.openai.com/v1/chat/completions",
        data=json.dumps(body).encode(), headers={"Content-Type":"application/json",
        "Authorization":"Bearer "+os.environ["OPENAI_API_KEY"]})
    reservation = reserve(rates)
    if tariff() != rates:
        raise ProviderNotice("Tarifa modificada. Reserva retenida.")
    # No retries. Ambiguous failures retain the whole reservation.
    try:
        with urllib.request.urlopen(request, timeout=90) as response:
            result = json.load(response)
    except (json.JSONDecodeError, UnicodeError):
        raise ProviderNotice("Consumo de GPT sin confirmar. Reserva retenida.") from None
    tokens = result.get("usage") if isinstance(result,dict) else None
    if not isinstance(tokens,dict) or result.get("model") != rates[0]:
        raise ProviderNotice("Modelo o consumo incierto. Reserva retenida.")
    i, o, total = (tokens.get(k) for k in ("prompt_tokens","completion_tokens","total_tokens"))
    if (any(type(n) is not int for n in (i,o,total)) or not 0 < i <= rates[1]
            or not 0 <= o <= OUTPUT or total != i+o or total > rates[1]):
        raise ProviderNotice("Consumo incierto. Reserva retenida.")
    with database() as db:
        updated = db.execute("""UPDATE ai_usage SET input_tokens=%s,output_tokens=%s,charged=%s,settled_at=clock_timestamp()
            WHERE id=%s AND charged IS NULL AND model=%s AND reserved>=%s""",
            (i,o,estimate(rates,i,o),reservation,rates[0],estimate(rates,i,o)))
        if updated.rowcount != 1:
            raise ProviderNotice("No se pudo confirmar el consumo.")
    return parse_text(result, "gpt")


def generate(provider, body, model, key, *, validate_video=None):
    if provider not in ("auto","gemini","gpt"):
        raise ProviderNotice("Proveedor no válido")
    system = body["systemInstruction"]["parts"][0]["text"]
    content = body["contents"][0]["parts"][0]["text"]
    if len((system+content).encode()) > MAX_BYTES:
        raise ProviderNotice("Reduce la entrada.")
    def paid(reason=None):
        try:
            return attributed(gpt(system, content), "gpt", reason)
        except ProviderNotice as exc:
            if reason:
                raise ProviderNotice(reason + " " + str(exc)) from None
            raise
        except (urllib.error.URLError, TimeoutError):
            raise ProviderNotice("GPT no respondió. Consulta las reservas antes de volver a intentarlo.") from None

    if provider == "gpt":
        return paid()
    automatic = provider == "auto" and os.getenv("ALLOW_GPT_FALLBACK") == "yes"

    def unavailable(reason):
        if automatic:
            return paid(reason)
        if provider == "auto":
            reason += " El cambio automático a GPT está desactivado."
        raise ProviderNotice(reason)

    if not key or not re.fullmatch(r"[a-zA-Z0-9._-]+", model):
        log_event("Gemini sin configurar: falta clave o modelo válido.")
        return unavailable("Gemini sin configurar.")
    models=gemini_models(model)
    video_request = any(
        isinstance(part, dict) and ("videoMetadata" in part or
        (part.get("inlineData") or {}).get("mimeType", "").startswith("video/"))
        for part in body["contents"][0]["parts"]
    )

    def quota_reason():
        limit=gemini_limit()
        if os.getenv("GEMINI_UNBILLED_PROJECT") != "yes":
            return "Cuota de Gemini no disponible: proyecto gratuito sin confirmar en la configuración."
        if not (os.getenv("GEMINI_DAILY_REQUESTS") or "").strip():
            return "Cuota de Gemini no disponible: límite diario sin configurar."
        if not limit:
            return "Cuota de Gemini no disponible: límite diario desactivado en la configuración."
        used=None
        try:
            with database() as db:
                row=db.execute("""SELECT attempts FROM gemini_quota
                    WHERE day=(now() AT TIME ZONE 'America/Los_Angeles')::date""").fetchone()
            used=row[0] if row else 0
        except Exception:
            pass
        if used is not None and used >= limit:
            return f"Cuota de Gemini agotada para hoy en este servidor ({used}/{limit} solicitudes locales). El límite local se renueva a medianoche de Los Ángeles."
        return "Cuota de Gemini no disponible: no se pudo reservar el límite local."

    review_draft=None
    last_code=None
    model_index=0
    tries={}
    attempts=0
    deadline=time.monotonic()+80

    def failure_message():
        if last_code==503:
            return "Gemini no está disponible temporalmente tras varios reintentos (HTTP 503). No se ha completado la solicitud."
        return "Gemini no está disponible temporalmente tras varios reintentos. No se ha completado la solicitud."

    attempt_limit=min(2,GEMINI_MAX_ATTEMPTS) if video_request else GEMINI_MAX_ATTEMPTS
    while attempts < attempt_limit:
        current=models[model_index]
        if time.monotonic() >= deadline-2:
            return unavailable(failure_message())
        day=reserve_free()
        if not day:
            reason=quota_reason() + f" Intentos enviados en esta operación: {attempts}."
            log_event("Gemini no llamado: "+reason)
            return unavailable(reason)
        attempts+=1
        tries[current]=tries.get(current,0)+1
        request=urllib.request.Request(
            "https://generativelanguage.googleapis.com/v1beta/models/"+current+":generateContent",
            data=json.dumps(body).encode(),headers={"Content-Type":"application/json","x-goog-api-key":key})
        try:
            with urllib.request.urlopen(request,timeout=min(90,max(1,deadline-time.monotonic()))) as response:
                result=json.load(response)
        except (json.JSONDecodeError, UnicodeError):
            log_event(f"Gemini respuesta ilegible modelo={current}.")
            log_provider_error(day[0])
            raise ProviderNotice("Gemini devolvió una respuesta ilegible. Revisa la petición.") from None
        except urllib.error.HTTPError as exc:
            detail=""
            try:
                raw=exc.read(1200).decode("utf-8","replace")
                try:
                    parsed=json.loads(raw)
                    error=parsed.get("error",{}) if isinstance(parsed,dict) else {}
                    if isinstance(error,dict):
                        detail=str(error.get("status",""))+": "+str(error.get("message",""))
                    else:
                        detail=raw
                except (ValueError,TypeError):
                    detail=raw
            except OSError:
                pass
            finally:
                exc.close()
            log_event(f"Gemini HTTP {exc.code} modelo={current} detalle={safe_detail(detail,key)!r}")
            log_provider_error(day[0])
            last_code=exc.code
            if review_draft is not None and exc.code in (429, 500, 502, 503, 504):
                review_draft["reviewStatus"]=exc.code
                log_event(f"Borrador sin validar recuperado tras HTTP {exc.code} en revisión.")
                return review_draft
            if exc.code == 429:
                return unavailable("Gemini ha alcanzado su límite de solicitudes.")
            low=detail.lower()
            model_problem=(exc.code == 404 or (exc.code == 400 and any(
                text in low for text in ("not found","not supported","unsupported","does not support",
                                         "unknown model","invalid model"))))
            if model_problem:
                model_index+=1
                if model_index < len(models) and attempts < attempt_limit:
                    log_event(f"Gemini cambia de modelo: {current} no disponible.")
                    continue
                return unavailable("Gemini rechazó la petición. Revisa la configuración y el contenido.")
            if exc.code == 503 or exc.code >= 500:
                if attempts >= attempt_limit:
                    return unavailable(failure_message())
                # Try unused configured models before repeating a busy video model.
                if video_request and exc.code == 503 and model_index + 1 < len(models):
                    model_index += 1
                elif tries[current] >= 2:
                    model_index+=1
                    if model_index >= len(models):
                        return unavailable(failure_message())
                delay=(4, 12, 24)[min(attempts-1, 2)] if video_request and exc.code == 503 else min(8,2*attempts)
                if deadline-time.monotonic() <= delay+2:
                    return unavailable(failure_message())
                log_event(f"Gemini HTTP {exc.code} en {current}; reintento {attempts+1}/{attempt_limit} en {delay}s.")
                time.sleep(delay)
                continue
            raise ProviderNotice("Gemini rechazó la petición. Revisa la configuración y el contenido.") from None
        except (urllib.error.URLError, TimeoutError) as exc:
            log_event(f"Gemini sin respuesta modelo={current} tipo={type(exc).__name__} detalle={safe_detail(getattr(exc,'reason',exc),key,200)!r}")
            log_provider_error(day[0])
            return unavailable("Gemini no respondió.")
        try:
            if not isinstance(result, dict):
                raise ProviderNotice("Gemini devolvió una respuesta vacía o incorrecta.")
            document=parse_text(result, "gemini", video=video_request)
        except ProviderNotice:
            log_provider_error(day[0])
            raise
        try:
            log_free(day[0],result)
        except ProviderNotice:
            log_provider_error(day[0])
            raise
        log_event(f"Gemini OK modelo={current} intento={attempts}.")
        if video_request and validate_video:
            issue = validate_video(document)
            if issue:
                if attempts < attempt_limit and model_index + 1 < len(models):
                    model_index += 1
                    review_draft=attributed(document, "gemini")
                    review_draft.update(modelUsed=current, reviewIssue=issue)
                    log_event("Revisión visual por incoherencia en la propuesta de vídeo. " + issue)
                    body = dict(body, systemInstruction={"parts":[{"text":system +
                        " Revisa el vídeo de forma independiente. Comprueba especialmente la evidencia "
                        "de cada regla y la compatibilidad del plan con los materiales y movimientos."}]})
                    continue
                raise ProviderNotice("Propuesta de vídeo descartada. " + issue)
        output=attributed(document, "gemini")
        output["modelUsed"]=current
        return output
    return unavailable(failure_message())
