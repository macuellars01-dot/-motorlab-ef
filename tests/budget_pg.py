"""Run via stdin in the isolated Compose app. Dedicated schema only."""
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch
from uuid import uuid4
import io
import json
import psycopg
import providers as p

schema = "test_" + uuid4().hex
with psycopg.connect() as db:
    db.execute("CREATE SCHEMA " + schema)


def connect():
    return psycopg.connect(options="-c search_path="+schema)


def attempt(rates):
    try:
        return p.reserve(rates)
    except ValueError:
        return None


with patch.object(p,"database",connect):
    with connect() as db:
        db.execute("""CREATE TABLE ai_usage(
            id bigserial PRIMARY KEY, started timestamptz NOT NULL DEFAULT now(),
            model text NOT NULL, reserved bigint NOT NULL, charged bigint,
            input_tokens bigint, output_tokens bigint)""")
        db.execute("""INSERT INTO ai_usage(started,model,reserved,charged)
            VALUES(now()-interval '2 months','fixture',5000000,5000000)""")
        p.initialize(db)
        p.initialize(db)
        assert db.execute("SELECT charged, settled_at FROM ai_usage").fetchall()==[(5000000,None)]
    with patch.dict("os.environ",GEMINI_UNBILLED_PROJECT="yes",GEMINI_DAILY_REQUESTS="2"):
        with ThreadPoolExecutor(5) as pool:
            days=list(pool.map(lambda _:p.reserve_free(),range(5)))
        assert sum(bool(d) for d in days)==2
        day=next(d[0] for d in days if d)
        p.log_free(day,{"usageMetadata":{"promptTokenCount":50,"candidatesTokenCount":10}})
        assert p.status()["geminiTokens"]==60
    rates = ("gpt-fixture",1000000,200,100,150)
    assert p.status()["microEUR"]==0
    with patch.object(p,"tariff",side_effect=[rates,ValueError("expired")]), patch.dict(
            "os.environ",OPENAI_API_KEY="fixture"),patch("urllib.request.urlopen") as remote:
        try:
            p.gpt("test","test")
        except ValueError:
            pass
        else:
            raise AssertionError("Expired tariff")
        remote.assert_not_called()
    assert p.status()["pending"]==0
    with patch.object(p,"tariff",return_value=rates), ThreadPoolExecutor(8) as pool:
        reservations = list(pool.map(attempt,[rates]*8))
    assert sum(bool(r) for r in reservations)==1
    assert p.status()["pending"]==1
    with connect() as db:
        db.execute("UPDATE ai_usage SET charged=reserved WHERE charged IS NULL")
    with patch.object(p,"tariff",return_value=rates),patch.dict("os.environ",OPENAI_ENABLED="yes"):
        assert attempt(rates) is None
        assert p.status()["blockedReason"]=="insufficient"
        assert p.status()["accountedMicroEUR"]==p.estimate(rates,rates[1],p.OUTPUT)
    response = dict(model="gpt-fixture",usage=dict(prompt_tokens=20,completion_tokens=10,total_tokens=30),
                    choices=[dict(message=dict(content='{"reply":"ok"}'))])
    with patch.object(p,"tariff",return_value=("gpt-fixture",32000,10,100,150)), patch.dict(
         "os.environ",OPENAI_API_KEY="fixture"),patch("urllib.request.urlopen",
         return_value=io.BytesIO(json.dumps(response).encode())):
        assert p.gpt("test","test")["reply"]=="ok"
    assert p.status()["outputTokens"]==10
    print("OK monthly rollover, concurrent reservations, cap, simulated GPT accounting")

    # Move only the request start to last month. Settlement was this month.
    before=p.status()
    with connect() as db:
        db.execute("UPDATE ai_usage SET started=now()-interval '1 month' WHERE settled_at IS NOT NULL")
    assert p.status()==before
    with connect() as db:
        db.execute("UPDATE ai_usage SET settled_at=started WHERE settled_at IS NOT NULL")
    assert p.status()["outputTokens"]==0

    small=("gpt-fixture",32000,10,100,150)
    with patch.object(p,"tariff",return_value=small),patch.dict("os.environ",OPENAI_API_KEY="fixture"),patch(
            "urllib.request.urlopen",side_effect=TimeoutError) as remote:
        try:
            p.gpt("test","test")
        except TimeoutError:
            pass
        else:
            raise AssertionError("Timeout expected")
        with connect() as db:
            db.execute("UPDATE ai_usage SET started=now()-interval '1 month' WHERE charged IS NULL")
        state=p.status()
        assert state["pending"]==1 and state["blockedReason"]=="pending"
        assert state["heldMicroEUR"]==p.estimate(small,small[1],p.OUTPUT)
        assert state["accountedMicroEUR"]+state["heldMicroEUR"]+state["remainingMicroEUR"]==p.CAP
        try:
            p.gpt("test","test")
        except ValueError:
            pass
        else:
            raise AssertionError("Pending request must block new calls")
        remote.assert_called_once()
    print("OK settlement across UTC months and unresolved timeout without retry")
