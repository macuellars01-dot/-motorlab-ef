import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import providers as p


class VideoRetry(unittest.TestCase):
    def simulate(self, codes, media, models=("a", "b", "c")):
        calls = []
        def send(req, timeout):
            calls.append(req.full_url.split("/models/")[1].split(":")[0])
            code = codes[len(calls)-1]
            if code:
                raise HTTPError(req.full_url, code, "", {}, io.BytesIO(b"{}"))
            return io.BytesIO(b"{}")
        parts = [{"text": "test"}] + ([media] if media else [])
        body = {"contents": [{"parts": parts}], "systemInstruction": {"parts": [{"text": "test"}]}}
        with patch.object(p, "GEMINI_MAX_ATTEMPTS", len(codes)), patch.object(p, "gemini_models", return_value=models), \
             patch.object(p, "reserve_free", return_value=(1,)) as quota, patch.object(p, "log_provider_error"), \
             patch.object(p, "log_free"), patch.object(p, "parse_text", return_value={"ok": True}), \
             patch.object(p, "log_event"), patch.object(p.time, "sleep"), patch.object(p.urllib.request, "urlopen", send):
            try:
                result = p.generate("gemini", body, "a", "test")
                self.assertTrue(result["ok"])
                self.assertEqual(codes[len(calls)-1], 0)
            except p.ProviderNotice as exc:
                self.assertIn("503" if codes[-1]==503 else "límite", str(exc))
            self.assertEqual(quota.call_count, len(calls))
        return calls

    def test_mp4(self):
        self.assertEqual(self.simulate([503,503,0], {"inlineData":{"mimeType":"video/mp4"}}), ["a","b","c"])

    def test_youtube(self):
        self.assertEqual(self.simulate([503,0], {"videoMetadata":{}}), ["a","b"])

    def test_limit(self):
        self.assertEqual(self.simulate([503,503], {"videoMetadata":{}}), ["a","b"])

    def test_quota(self):
        self.assertEqual(self.simulate([429], {"videoMetadata":{}}), ["a"])

    def test_text(self):
        self.assertEqual(self.simulate([503,0], None), ["a","a"])

    def test_single(self):
        self.assertEqual(self.simulate([503,0], {"videoMetadata":{}}, ["a"]), ["a","a"])


if __name__ == "__main__":
    unittest.main()
