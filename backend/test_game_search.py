import io
import json
import unittest
from unittest.mock import patch
from game_search import search_games, read_reference
from ludo_ai import chat

class SearchTests(unittest.TestCase):
    def test_search(self):
        data={"query":{"search":[{"title":"Juego tradicional"}]}}
        with patch("urllib.request.urlopen",side_effect=lambda *a,**k:io.BytesIO(json.dumps(data).encode())):
            results=search_games("juegos")
        self.assertEqual(len(results),2)
        self.assertTrue(all(r["status"]=="reference_only" for r in results))
    def test_extract(self):
        data={"query":{"pages":[{"title":"Juego","extract":"Reglas de ejemplo"}]}}
        with patch("urllib.request.urlopen",return_value=io.BytesIO(json.dumps(data).encode())):
            result=chat({"operation":"read_reference","url":"https://es.wikipedia.org/wiki/Juego"})
        self.assertEqual(result["reference"]["text"],"Reglas de ejemplo")
    def test_reject_external_host(self):
        with patch("urllib.request.urlopen") as mock:
            with self.assertRaises(ValueError):
                read_reference("https://es.wikipedia.org.example.com/wiki/Juego")
            mock.assert_not_called()
    def test_reject_local_host(self):
        with patch("urllib.request.urlopen") as mock:
            with self.assertRaises(ValueError):
                read_reference("http://127.0.0.1/wiki/Juego")
            mock.assert_not_called()
    def test_empty_extract(self):
        with patch("urllib.request.urlopen",return_value=io.BytesIO(b'{"query":{"pages":[]}}')):
            with self.assertRaises(ValueError):
                read_reference("https://es.wikipedia.org/wiki/Juego")
