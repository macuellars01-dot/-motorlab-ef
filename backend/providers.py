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


class ProviderNotice(ValueError):
    """Only predetermined messages suitable for display in the application."""


def log_event(message):
    print("[ludomundo-proveedor] " + message, file=sys.stderr, flush=True)


def safe_detail(text, key, limit=400):
    if key:
        text = text.replace(key, "[redactado]")
    return " ".join(str(text).split())[:limit]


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
                   output_tokens=output_tokens+%s WHERE day=%s""",(inputs,outputs,day))


def status():
    with database() as db:
        amount, inputs, outputs, pending, held = usage(db)
        free=db.execute("""SELECT attempts,input_tokens,output_tokens FROM gemini_quota
            WHERE day=(now() AT TIME ZONE 'America/Los_Angeles')::date""").fetchone() or (0,0,0)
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
                geminiAttempts=free[0],geminiLimit=gemini_limit(),geminiTokens=sum(free[1:]),microEUR=amount, maximum=maximum, inputTokens=inputs,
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


def parse_text(result, provider):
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
        document = json.loads(text)
        if not isinstance(document, dict) or not isinstance(document.get("reply"), str):
            raise TypeError
        return document
    except (AttributeError, IndexError, KeyError, TypeError, json.JSONDecodeError):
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


def generate(provider, body, model, key):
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
    try:
        retry_503 = json.loads(content).get("operation") == "generate_diagram"
    except (ValueError, AttributeError):
        retry_503 = False
    request = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",
        data=json.dumps(body).encode(),headers={"Content-Type":"application/json","x-goog-api-key":key})
    deadline = time.monotonic()+80
    for attempt in range(2 if retry_503 else 1):
        day=reserve_free()
        if not day:
            limit=gemini_limit()
            if os.getenv("GEMINI_UNBILLED_PROJECT") != "yes":
                reason="Cuota de Gemini no disponible: proyecto gratuito sin confirmar en la configuración."
            elif not (os.getenv("GEMINI_DAILY_REQUESTS") or "").strip():
                reason="Cuota de Gemini no disponible: límite diario sin configurar."
            elif not limit:
                reason="Cuota de Gemini no disponible: límite diario desactivado en la configuración."
            else:
                used=None
                try:
                    with database() as db:
                        row=db.execute("""SELECT attempts FROM gemini_quota
                            WHERE day=(now() AT TIME ZONE 'America/Los_Angeles')::date""").fetchone()
                    used=row[0] if row else 0
                except Exception:
                    pass
                if used is not None and used >= limit:
                    reason=f"Cuota de Gemini agotada para hoy en este servidor ({used}/{limit} solicitudes locales). No se ha enviado ninguna solicitud nueva; se restablece mañana."
                else:
                    reason="Cuota de Gemini no disponible: no se pudo reservar el límite local."
            log_event("Gemini no llamado: "+reason)
            return unavailable(reason)
        try:
            with urllib.request.urlopen(request,timeout=max(1,deadline-time.monotonic()) if retry_503 else 90) as response:
                result=json.load(response)
            break
        except (json.JSONDecodeError, UnicodeError):
            log_event(f"Gemini respuesta ilegible modelo={model}.")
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
            log_event(f"Gemini HTTP {exc.code} modelo={model} detalle={safe_detail(detail,key)!r}")
            if exc.code == 429:
                return unavailable("Gemini ha alcanzado su límite de solicitudes.")
            if exc.code == 503 and retry_503:
                exc.close()
                if attempt == 0 and deadline-time.monotonic()>10:
                    time.sleep(2)
                    continue
                return unavailable("Gemini no está disponible (HTTP 503). No se ha generado una escena nueva; se conserva la anterior.")
            if exc.code >= 500:
                return unavailable("Gemini no está disponible.")
            raise ProviderNotice("Gemini rechazó la petición. Revisa la configuración y el contenido.") from None
        except (urllib.error.URLError, TimeoutError) as exc:
            log_event(f"Gemini sin respuesta modelo={model} tipo={type(exc).__name__} detalle={safe_detail(getattr(exc,'reason',exc),key,200)!r}")
            return unavailable("Gemini no respondió.")
    if not isinstance(result, dict):
        raise ProviderNotice("Gemini devolvió una respuesta vacía o incorrecta.")
    log_free(day[0],result)
    return attributed(parse_text(result, "gemini"), "gemini")
