import io
import json
import unittest
from unittest.mock import patch
import providers


class UsageGuard(unittest.TestCase):
    def test_inconsistent_responses_hold_reservation(self):
        usage = dict(prompt_tokens=20, completion_tokens=10, total_tokens=30)
        for data in [
            {}, dict(model="other", usage=usage),
            dict(model="gpt-fixture", usage=dict(usage,total_tokens=31)),
            dict(model="gpt-fixture", usage=dict(usage,completion_tokens=True)),
            dict(model="gpt-fixture", usage=dict(usage,prompt_tokens=31999,total_tokens=32009)),
            dict(model="gpt-fixture", usage=dict(usage,completion_tokens=4097,total_tokens=4117)),
        ]:
            with self.subTest(data=data), patch.dict("os.environ",OPENAI_API_KEY="fixture"), \
                 patch.object(providers,"tariff",return_value=("gpt-fixture",32000,10,100,150)), \
                 patch.object(providers,"reserve",return_value=1) as reserve, \
                 patch("urllib.request.urlopen",return_value=io.BytesIO(json.dumps(data).encode())), \
                 patch.object(providers,"database") as db:
                with self.assertRaisesRegex(ValueError,"Reserva retenida"):
                    providers.gpt("test","test")
                reserve.assert_called_once()
                db.assert_not_called()

    def test_expired_after_commit_never_contacts_provider(self):
        rates=("gpt-fixture",32000,10,100,150)
        with patch.dict("os.environ",OPENAI_API_KEY="fixture"), \
             patch.object(providers,"tariff",side_effect=[rates,ValueError("expired")]), \
             patch.object(providers,"reserve",return_value=1) as reserve, \
             patch("urllib.request.urlopen") as remote:
            with self.assertRaisesRegex(ValueError,"expired"):
                providers.gpt("test","test")
            reserve.assert_called_once_with(rates)
            remote.assert_not_called()

    def test_invalid_tariff_discloses_no_config(self):
        with patch.object(providers,"database") as connect, \
             patch.object(providers,"usage",return_value=(0,0,0,0,0)), \
             patch.dict("os.environ",{"OPENAI_ENABLED":"yes","OPENAI_API_KEY":"fixture-secret"},clear=True):
            connect.return_value.__enter__.return_value.execute.return_value.fetchone.return_value=None
            status=providers.status()
            self.assertEqual(status["blockedReason"],"unverified")
            self.assertIsNone(status["maximum"])
            self.assertNotIn("fixture-secret",json.dumps(status))

    def test_attribution_ignores_model_claims(self):
        from ludo_ai import chat
        content=json.dumps(dict(reply="ok",providerUsed="gpt",fallbackReason="false"))
        data=dict(candidates=[dict(content=dict(parts=[dict(text=content)]))])
        with patch.dict("os.environ",{"GEMINI_MODEL":"fixture","GEMINI_API_KEY":"fixture"},clear=True), \
             patch.object(providers,"reserve_free",return_value=("day",)),patch.object(providers,"log_free"), \
             patch("urllib.request.urlopen",return_value=io.BytesIO(json.dumps(data).encode())):
            result=chat({"provider":"auto"})
            self.assertEqual(result["providerUsed"],"gemini")
            self.assertIsNone(result["fallbackReason"])

    def test_free_limit_and_disabled_payment(self):
        from ludo_ai import chat
        settings=dict(GEMINI_MODEL="fixture",GEMINI_API_KEY="private-test",ALLOW_GPT_FALLBACK="yes")
        with patch.dict("os.environ",settings,clear=True),patch.object(providers,"reserve_free",return_value=None), \
             patch("urllib.request.urlopen") as remote:
            with self.assertRaisesRegex(providers.ProviderNotice,"Cuota de Gemini.*GPT bloqueado") as err:
                chat({"provider":"auto"})
            self.assertNotIn("private-test",str(err.exception))
            remote.assert_not_called()
