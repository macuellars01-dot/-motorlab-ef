import io
import json
import unittest
from unittest.mock import patch
from ludo_ai import chat

class StudioPaths(unittest.TestCase):
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free"),patch("providers.log_provider_error")):
            mock.start()
            self.addCleanup(mock.stop)
    def run_item(self, item):
        proposal = {"format":"ludomundo-diagram-v1","gameId":"g1","items":[item]}
        response = {"candidates":[{"content":{"parts":[{"text":json.dumps({"reply":"ok","proposal":proposal})}]}}]}
        with patch.dict("os.environ", {"GEMINI_API_KEY":"fake","GEMINI_MODEL":"test"}), patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps(response).encode())):
            return chat({"catalog":[{"id":"g1"}],"prompt":"diagram"})["proposal"]
    def test_materials(self):
        for kind in ("blue","red","cone","hoop","ball","stick","rope","bench","mat","racket"):
            with self.subTest(kind=kind):
                self.run_item({"kind":kind,"x":20,"y":20})
    def test_legacy(self):
        self.run_item({"kind":"blue","x":20,"y":20,"tx":100,"ty":100})
    def test_path(self):
        self.run_item({"kind":"blue","x":20,"y":20,"path":[{"x":100,"y":100}]*12})
    def test_invalid(self):
        for extra in ({"path":[{"x":100,"y":100}]*13},{"path":[{"x":600,"y":20}]},{"path":[{"x":20}]},{"path":[{"x":True,"y":20}]},{"path":"bad"},{"path":[],"tx":100,"ty":100},{"tx":100}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                self.run_item({"kind":"blue","x":20,"y":20,**extra})
if __name__ == "__main__":
    unittest.main()
