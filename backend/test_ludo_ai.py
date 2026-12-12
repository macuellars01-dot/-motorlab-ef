import io
import json
import os
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from ludo_ai import chat

class AdapterTests(unittest.TestCase):
    def setUp(self):
        for mock in (patch("providers.reserve_free",return_value=("fixture",)),patch("providers.log_free")):
            mock.start()
            self.addCleanup(mock.stop)
        self.env = patch.dict(os.environ, {"GEMINI_API_KEY":"test-only","GEMINI_MODEL":"test-model"})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.payload = {"prompt":"test","catalog":[{"id":"fixture-game"}]}
    def run_proposal(self, proposal):
        result = {"candidates":[{"content":{"parts":[{"text":json.dumps({"reply":"ok","proposal":proposal})}]}}]}
        with patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps(result).encode())):
            return chat(self.payload)
    def test_valid_diagram(self):
        p={"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":60,"y":100,"tx":500,"ty":100}]}
        self.assertEqual(self.run_proposal(p)["proposal"],p)
    def test_unknown_game(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-chat-import-v1","sessions":[{"games":[{"id":"unknown"}]}]})
    def test_invalid_coordinate(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":900,"y":100}]})
    def test_incomplete_destination(self):
        with self.assertRaises(ValueError):
            self.run_proposal({"format":"ludomundo-diagram-v1","gameId":"fixture-game","items":[{"kind":"blue","x":60,"y":100,"tx":500}]})
    def test_original_game_review(self):
        g=self.run_proposal({"format":"ludomundo-games-import-v1","games":[{"id":"invented","title":"fixture"}]})["proposal"]["games"][0]
        self.assertNotIn("id",g)
        self.assertTrue(g["needsReview"])
    def test_quota_no_fallback(self):
        with patch("urllib.request.urlopen",side_effect=HTTPError("https://example.invalid",429,"quota",{},None)) as mock:
            with self.assertRaisesRegex(ValueError,"Cuota agotada"):
                chat(self.payload)
            self.assertEqual(mock.call_count,1)
if __name__=="__main__":
    unittest.main()
