import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import providers as p
from ludo_ai import chat


class Budget(unittest.TestCase):
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free"),patch("providers.log_provider_error")):
            mock.start()
            self.addCleanup(mock.stop)
        env = patch.dict("os.environ", {}, clear=True)
        env.start()
        self.addCleanup(env.stop)

    def test_disabled(self):
        with patch("urllib.request.urlopen") as send, self.assertRaises(ValueError):
            chat({"provider":"gpt"})
        send.assert_not_called()

    def test_stale_price(self):
        with patch.dict("os.environ", OPENAI_ENABLED="yes", OPENAI_MODEL="gpt-fixture",
                        VERIFIED_PRICE_MODEL="gpt-fixture", VERIFIED_PRICE_UTC="2000-01-01",
                        OPENAI_API_KEY="fixture", DEDICATED_HARD_CAP_CONFIRMED="yes"):
            with self.assertRaises(ValueError):
                p.tariff()

    def test_margin_and_rounding(self):
        self.assertEqual(p.estimate(("m", 1000000, 100, 200, 150), 1000000, 0), 1500000)
        self.assertEqual(p.estimate(("m", 10000, 1, 1, 150), 1, 0), 1)

    def test_quota_authorized_fallback(self):
        with patch.dict("os.environ", GEMINI_MODEL="model", GEMINI_API_KEY="fixture",
                        ALLOW_GPT_FALLBACK="yes"), patch("urllib.request.urlopen",
                        side_effect=HTTPError("https://example.invalid",429,"",{},None)), patch(
                        "providers.gpt",return_value={"reply":"ok"}) as gpt:
            result=chat({"provider":"auto"})
            self.assertEqual(result["reply"],"ok")
            self.assertEqual(result["providerUsed"],"gpt")
            self.assertIn("límite de solicitudes",result["fallbackReason"])
            with self.assertRaises(ValueError):
                chat({"provider":"gemini"})
            self.assertEqual(gpt.call_count,1)

    def test_structured(self):
        phases = {"Calentamiento":10,"Parte principal":30,"Vuelta a la calma":5}
        games = [dict(id=str(n),phase=k,minutes=v) for n,(k,v) in enumerate(phases.items())]
        payload = dict(operation="generate_session", grade=5, duration=45, count=3,
                       phases=phases, materials=[], required_materials=[],students=25, space="Exterior",
                       stock={"aro":0,"pelota":0},catalog=[dict(id=g["id"],equipment={}) for g in games])
        proposal=dict(format="ludomundo-chat-import-v1",units=[],sessions=[dict(name="EF",games=games)])
        with patch("providers.generate",return_value=dict(reply="ok",proposal=proposal)):
            self.assertTrue(chat(payload)["validation"]["valid"])
            games[0]["minutes"]=9
            with self.assertRaises(ValueError):
                chat(payload)

    def test_unusable_gemini_output_never_goes_to_gpt(self):
        for result in [None, {}, {"candidates":[]},
                       {"candidates":[{"finishReason":"MAX_TOKENS","content":{"parts":[{"text":'{"reply":"truncated"}'}]}}]},
                       {"candidates":[{"finishReason":"SAFETY"}]},
                       {"candidates":[{"content":{"parts":[{"text":"private-fixture"}]}}]}]:
            with self.subTest(result=result), patch.dict("os.environ", GEMINI_MODEL="model",
                    GEMINI_API_KEY="fixture", ALLOW_GPT_FALLBACK="yes"), patch("providers.gpt") as paid, patch(
                    "urllib.request.urlopen", return_value=io.BytesIO(json.dumps(result).encode())) as send:
                with self.assertRaises(p.ProviderNotice) as err:
                    chat({"provider":"auto"})
                self.assertNotIn("private-fixture",str(err.exception))
                self.assertEqual(send.call_count,1)
                paid.assert_not_called()

    def test_reject_incomplete_gpt_even_if_valid_json(self):
        message=dict(content='{"reply":"partial"}')
        for choice in [dict(finish_reason="length",message=message),
                       dict(message=dict(message,refusal="private-fixture")),dict(message={})]:
            with self.assertRaises(p.ProviderNotice):
                p.parse_text(dict(choices=[choice]),"gpt")

class GeminiConfiguration(unittest.TestCase):
    def test_fallback_models_default_and_custom(self):
        with patch.dict("os.environ", {}, clear=True):
            models=p.gemini_models("primary")
            self.assertEqual(models[0],"primary")
            self.assertEqual(models[1:],list(p.DEFAULT_GEMINI_FALLBACKS))
        with patch.dict("os.environ", {"GEMINI_FALLBACK_MODELS":""}, clear=True):
            self.assertEqual(p.gemini_models("primary")[1:],list(p.DEFAULT_GEMINI_FALLBACKS))
        with patch.dict("os.environ", {"GEMINI_FALLBACK_MODELS":"alt.one, alt.one, bad/model, alt.two"}, clear=True):
            self.assertEqual(p.gemini_models("primary"),["primary","alt.one","alt.two"])

    def test_initialize_adds_metrics_without_clearing_quota(self):
        calls=[]
        class Db:
            def execute(self, sql, params=None):
                calls.append(sql)
        p.initialize(Db())
        joined=" ".join(calls)
        self.assertIn("CREATE TABLE IF NOT EXISTS gemini_quota",joined)
        self.assertIn("ADD COLUMN IF NOT EXISTS completed",joined)
        self.assertIn("ADD COLUMN IF NOT EXISTS provider_errors",joined)
        self.assertNotIn("DELETE",joined)
        self.assertNotIn("DROP",joined)
        self.assertNotIn("TRUNCATE",joined)

class TokenAccounting(unittest.TestCase):
    def test_invalid_quota_metadata(self):
        with patch("providers.database") as db:
            for meta in [None, {"thoughtsTokenCount":-1},{"promptTokenCount":True}]:
                with self.assertRaises(p.ProviderNotice):
                    p.log_free("fixture",dict(usageMetadata=meta))
            db.assert_not_called()

class SafeDetail(unittest.TestCase):
    def test_non_string_details_never_crash(self):
        # La razón de un TimeoutError u otros objetos no deben enmascarar el
        # aviso real del proveedor con un AttributeError genérico.
        for detail in (TimeoutError("read timed out"), None, 42, {"k": "v"}, Exception("x")):
            rendered=p.safe_detail(detail,"secret-key")
            self.assertIsInstance(rendered,str)
            self.assertNotIn("secret-key",rendered)
        self.assertIn("[redactado]",p.safe_detail("token secret-key dentro","secret-key"))
