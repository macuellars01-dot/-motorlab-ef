import io
import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import providers as p
from ludo_ai import chat


class Budget(unittest.TestCase):
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free")):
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
