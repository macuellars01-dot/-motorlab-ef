"""Text-only requests. Monetary amounts are integer microeuros including margin."""
import json
import os
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone

CAP = 5_000_000
OUTPUT = 4096
MAX_BYTES = 100_000


def tariff():
    env = os.environ
    model = env.get("OPENAI_MODEL", "")
    if (env.get("OPENAI_ENABLED") != "yes" or not env.get("OPENAI_API_KEY")
            or not re.fullmatch(r"gpt-[a-zA-Z0-9._-]+", model)
            or env.get("VERIFIED_PRICE_MODEL") != model
            or env.get("VERIFIED_PRICE_UTC") != datetime.now(timezone.utc).date().isoformat()
            or env.get("DEDICATED_HARD_CAP_CONFIRMED") != "yes"):
        raise ValueError("GPT bloqueado. Faltan autorización o límites de coste verificables.")
    # Upper bounds for this pinned model, including uncached input and reasoning.
    context, incoming, outgoing, factor = (int(env.get(k, "0")) for k in (
        "MODEL_CONTEXT_LIMIT", "MAX_USD_CENTS_PER_M_INPUT",
        "MAX_USD_CENTS_PER_M_OUTPUT", "EUR_PER_USD_TAX_MARGIN_PERCENT"))
    if not 8192 <= context <= 2_000_000 or min(incoming, outgoing) <= 0 or factor < 150:
        raise ValueError("Tarifa o margen no verificables.")
    return model, context, incoming, outgoing, factor


def estimate(rates, inputs, outputs):
    _, _, incoming, outgoing, factor = rates
    return ((incoming*inputs + outgoing*outputs)*factor + 9999)//10000


def initialize(db):
    db.execute("""CREATE TABLE IF NOT EXISTS ai_usage(
        id bigserial PRIMARY KEY, started timestamptz NOT NULL DEFAULT now(),
        model text NOT NULL, reserved bigint NOT NULL, charged bigint,
        input_tokens bigint, output_tokens bigint)""")


def usage(db):
    # Keep unresolved calls reserved even across UTC month boundaries.
    return db.execute("""SELECT coalesce(sum(coalesce(charged,reserved)),0)::bigint,
        coalesce(sum(input_tokens),0)::bigint,coalesce(sum(output_tokens),0)::bigint,
        count(*) FILTER(WHERE charged IS NULL)
        FROM ai_usage WHERE charged IS NULL OR started >=
        date_trunc('month',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'""").fetchone()


def database():
    import psycopg
    return psycopg.connect()


def status():
    with database() as db:
        amount, inputs, outputs, pending = usage(db)
    try:
        rates = tariff()
        maximum = estimate(rates, rates[1], OUTPUT)
    except ValueError:
        maximum = None
    return dict(microEUR=amount, maximum=maximum, inputTokens=inputs,
                outputTokens=outputs, pending=pending, cap=CAP)


def reserve(rates):
    maximum = estimate(rates, rates[1], OUTPUT)
    with database() as db:
        db.execute("LOCK TABLE ai_usage IN SHARE ROW EXCLUSIVE MODE")
        amount, _, _, pending = usage(db)
        if pending or maximum + amount > CAP:
            raise ValueError("GPT bloqueado por reserva pendiente o presupuesto insuficiente.")
        return db.execute("INSERT INTO ai_usage(model,reserved) VALUES(%s,%s) RETURNING id",
                          (rates[0], maximum)).fetchone()[0]


def gpt(system, content):
    rates = tariff()
    if len((system+content).encode()) > min(MAX_BYTES, rates[1]-OUTPUT-512):
        raise ValueError("Entrada demasiado larga.")
    body = dict(model=rates[0], store=False, max_completion_tokens=OUTPUT,
                response_format={"type":"json_object"},
                messages=[dict(role="system", content=system), dict(role="user", content=content)])
    request = urllib.request.Request("https://api.openai.com/v1/chat/completions",
        data=json.dumps(body).encode(), headers={"Content-Type":"application/json",
        "Authorization":"Bearer "+os.environ["OPENAI_API_KEY"]})
    reservation = reserve(rates)
    # No retries. Ambiguous failures retain the whole reservation.
    with urllib.request.urlopen(request, timeout=90) as response:
        result = json.load(response)
    tokens = result["usage"]
    i, o = tokens["prompt_tokens"], tokens["completion_tokens"]
    if type(i) is not int or type(o) is not int or not (0 < i <= rates[1] and 0 <= o <= OUTPUT):
        raise ValueError("Consumo incierto. Reserva retenida.")
    with database() as db:
        db.execute("""UPDATE ai_usage SET input_tokens=%s,output_tokens=%s,charged=%s
            WHERE id=%s AND charged IS NULL""", (i,o,estimate(rates,i,o),reservation))
    return json.loads(result["choices"][0]["message"]["content"])


def generate(provider, body, model, key):
    if provider not in ("auto","gemini","gpt"):
        raise ValueError("Proveedor no válido")
    system = body["systemInstruction"]["parts"][0]["text"]
    content = body["contents"][0]["parts"][0]["text"]
    if len((system+content).encode()) > MAX_BYTES:
        raise ValueError("Reduce la entrada.")
    if provider == "gpt":
        return gpt(system, content)
    automatic = provider == "auto" and os.getenv("ALLOW_GPT_FALLBACK") == "yes"
    if not key or not re.fullmatch(r"[a-zA-Z0-9._-]+", model):
        if automatic:
            return gpt(system, content)
        raise ValueError("Gemini sin configurar.")
    request = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",
        data=json.dumps(body).encode(),headers={"Content-Type":"application/json","x-goog-api-key":key})
    try:
        with urllib.request.urlopen(request,timeout=90) as response:
            result=json.load(response)
    except urllib.error.HTTPError as exc:
        if automatic and (exc.code==429 or exc.code>=500):
            return gpt(system,content)
        raise ValueError("Cuota agotada." if exc.code==429 else "Gemini no disponible.") from None
    except (urllib.error.URLError, TimeoutError):
        if automatic:
            return gpt(system,content)
        raise ValueError("Gemini no disponible.") from None
    parts=result["candidates"][0]["content"]["parts"]
    return json.loads("".join(p.get("text","") for p in parts if not p.get("thought")))
