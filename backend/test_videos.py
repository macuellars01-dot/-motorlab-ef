import io
import json
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from game_search import search_videos


class VideoSearch(unittest.TestCase):
    def test_only_verified_hosts_and_video_mime(self):
        item = dict(mime="video/webm",url="https://upload.wikimedia.org/wikipedia/commons/test.webm",
                    descriptionurl="https://commons.wikimedia.org/wiki/File:Test.webm")
        variants = [item,item,dict(item,mime="image/jpeg"),dict(item,url="https://example.org/a"),
                    dict(item,descriptionurl="https://commons.wikimedia.org.example.org/wiki/File:X"),
                    dict(item,url="javascript:alert(1)")]
        pages = [dict(title="File:Test.webm",imageinfo=[v]) for v in variants]
        with patch("urllib.request.urlopen",return_value=io.BytesIO(json.dumps(
                {"query":{"pages":pages}}).encode())) as send:
            results = search_videos("balón & aros")
        self.assertEqual(len(results),1)
        self.assertEqual(results[0]["source"],item["descriptionurl"])
        url = urlsplit(send.call_args.args[0].full_url)
        self.assertEqual(url.hostname,"commons.wikimedia.org")
        self.assertEqual(parse_qs(url.query)["gsrsearch"],["balón aros filetype:video"])

    def test_invalid_queries(self):
        with patch("urllib.request.urlopen") as send:
            for term in (None,""," ","!", "a"*161):
                with self.assertRaises(ValueError):
                    search_videos(term)
            send.assert_not_called()

    def test_busy_service_is_not_an_empty_search(self):
        with patch("urllib.request.urlopen",return_value=io.BytesIO(b'{"error":{"code":"maxlag"}}')):
            with self.assertRaises(RuntimeError):
                search_videos("relevos")
