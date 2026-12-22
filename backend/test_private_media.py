import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch, Mock
import private_media as media


class PrivateMedia(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        active = patch.object(media, "ROOT", self.root)
        active.start()
        self.addCleanup(active.stop)
        (self.root/"videos").mkdir()
        (self.root/"videos/prueba 1.mp4").write_bytes(b"0123456789")

    def test_cookie(self):
        handler = Mock()
        with patch("time.time", return_value=100):
            media.grant(handler, b"private-key")
            cookie = handler.send_header.call_args.args[1]
            self.assertNotIn("private-key", cookie)
            for flag in ("Secure", "HttpOnly", "SameSite=Strict"):
                self.assertIn(flag, cookie)
            headers = {"Cookie":cookie.split(";")[0]}
            self.assertTrue(media.allowed(headers, b"private-key"))
            self.assertFalse(media.allowed(headers, b"another"))
        self.assertFalse(media.allowed(headers, b"private-key"))
        self.assertFalse(media.allowed({}, b"private-key"))

    def test_range(self):
        for value, expected in [("0-1",(0,1)), ("8-",(8,9)), ("-3",(7,9)), ("4-90",(4,9))]:
            self.assertEqual(media.interval("bytes="+value,10), expected)
        for value in ("bytes=10-", "bytes=-0", "bytes=-", "bytes=4-1", "bytes=1-2,4-5"):
            with self.assertRaises(ValueError):
                media.interval(value,10)

    def test_files(self):
        for prefix in ("", "/motorlab/media", "/media"):
            stream,size,mime=media.open_media(prefix+"/videos/prueba%201.mp4")
            with stream:
                self.assertEqual((size,mime),(10,"video/mp4"))
        (self.root/"videos/link.mp4").symlink_to(self.root/"videos/prueba 1.mp4")
        (self.root/"videos/doc.html").write_text("no")
        for path in ("link.mp4","doc.html","%2e%2e/file.mp4","a%2fb.mp4"):
            with self.assertRaises((ValueError,OSError)):
                media.open_media("/videos/"+path)

    def test_explicit_aliases_only(self):
        with patch.dict("os.environ", LUDO_LEGACY_MEDIA="https://alpha.invalid:8443/club https://beta.invalid/media/"):
            self.assertEqual(media.legacy_bases(), ["https://alpha.invalid:8443/club/", "https://beta.invalid/media/"])
        for value in ("https://user:pass@alpha.invalid", "https://alpha.invalid/?key=123",
                      "ftp://alpha.invalid", "https://alpha.invalid:70000"):
            with patch.dict("os.environ", LUDO_LEGACY_MEDIA=value), self.assertRaises(ValueError):
                media.legacy_bases()

    def test_unicode_exact_priority_and_empty_file(self):
        folder = self.root/"videos"
        decomposed = folder/"a\u0301.mp4"
        decomposed.write_bytes(b"fallback")
        url = "/videos/%C3%A1.mp4"
        with media.open_media(url)[0] as stream:
            self.assertEqual(stream.read(), b"fallback")
        exact = folder/"á.mp4"
        exact.write_bytes(b"primary")
        with media.open_media(url)[0] as stream:
            self.assertEqual(stream.read(), b"primary")
        exact.write_bytes(b"")
        with self.assertRaises(ValueError):
            media.open_media(url)

    def test_unicode_ambiguous_link_and_case_rejected(self):
        folder = self.root/"videos"
        existing = set(os.listdir(folder))
        for name in ("A\u030a.mp4", "Å.mp4"):
            (folder/name).write_bytes(b"test")
        created = set(os.listdir(folder)) - existing
        if len(created) == 2:
            with self.assertRaises(ValueError):
                media.open_media("/videos/Å.mp4")
        (folder/"a\u0301.mp4").symlink_to(folder/"prueba 1.mp4")
        with self.assertRaises(OSError):
            media.open_media("/videos/á.mp4")
        if not (folder/"Á.mp4").exists():
            with self.assertRaises(FileNotFoundError):
                media.open_media("/videos/Á.mp4")
