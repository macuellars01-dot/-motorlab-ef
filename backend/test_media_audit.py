from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from media_audit import audit


class MediaAudit(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.roots = [Path(tmp.name)/s for s in ("original", "copy")]
        for root in self.roots:
            (root/"images").mkdir(parents=True)
            (root/"images/á b.jpg").write_bytes(b"abc")
        self.base = "https://example.org/media"
        self.ref = self.base + "/images/%C3%A1%20b.jpg"

    def check_media(self, *urls):
        return audit([dict(type="game", data=dict(imageUrls=urls))], self.base, *self.roots)

    def test_duplicates_and_other_hosts(self):
        result = self.check_media(self.ref, self.ref+"?v=1", "https://example.net/image.jpg")
        self.assertEqual((result["checked"],result["other"]), (1,1))

    def test_missing_and_changed(self):
        (self.roots[1]/"images/á b.jpg").write_bytes(b"xyz")
        result = self.check_media(self.ref, self.base+"/videos/absent.mp4")
        self.assertEqual((result["changed"],result["missing_source"],result["missing_copy"]), (1,1,1))

    def test_invalid_paths(self):
        (self.roots[1]/"images/link").symlink_to(self.roots[0])
        for tail in ("%2e%2e/name", "a%2fb", "link/name"):
            with self.assertRaises(ValueError):
                self.check_media(self.base+"/images/"+tail)

    def test_relative_media_and_private_report(self):
        result = self.check_media(self.ref, "/images/á%20b.jpg", "./images/á b.jpg",
                                  "/media/images/á b.jpg", "images/privado.jpg?secret=123",
                                  "//example.net/images/á%20b.jpg")
        self.assertEqual(result["checked"], 1)
        self.assertEqual(result["other"], 1)
        self.assertEqual(result["missing_copy"], 1)
        self.assertEqual(result["issues"][0], dict(record=1, field="imageUrls[4]", reason="missing_source"))
        for private in ("privado", "secret", "example.net"):
            self.assertNotIn(private, str(result))

    def test_relative_traversal_and_bounded_diagnostics(self):
        with self.assertRaises(ValueError):
            self.check_media("/videos/%2e%2e/test.mp4")
        result = self.check_media(*(f"images/{i}.jpg" for i in range(25)))
        self.assertEqual(result["missing_source"], 25)
        self.assertEqual(len(result["issues"]), 20)

    def test_equal_but_unsupported_and_wrong_field(self):
        for root in self.roots:
            (root/"images/privado.heic").write_bytes(b"identical")
        row = dict(type="game", data=dict(imageUrls=[self.ref, "images/privado.heic"],
                                          videoUrl=self.ref))
        result = audit([row], self.base, *self.roots)
        self.assertEqual((result["checked"], result["unsupported"]), (2, 2))
        self.assertEqual([i["field"] for i in result["issues"]], ["videoUrl", "imageUrls[1]"])
        self.assertNotIn("privado", str(result))

    def test_uppercase_video_extension_and_encoded_dot(self):
        for root in self.roots:
            (root/"videos").mkdir()
            (root/"videos/demo.MOV").write_bytes(b"identical")
        row = dict(type="game", data=dict(videoUrl="videos/demo%2EMOV"))
        result = audit([row], self.base, *self.roots)
        self.assertEqual((result["checked"], result["unsupported"]), (1, 0))

    def test_hard_link_is_not_an_independent_copy(self):
        src, dst = [r/"images/á b.jpg" for r in self.roots]
        dst.unlink()
        dst.hardlink_to(src)
        with self.assertRaisesRegex(ValueError, "copia independiente"):
            self.check_media(self.ref)

    def test_replacement_during_read(self):
        import hashlib
        from unittest.mock import patch
        original = hashlib.file_digest
        def replace(stream, algorithm):
            result = original(stream, algorithm)
            path = Path(stream.name)
            other = path.with_suffix(".tmp")
            other.write_bytes(b"abc")
            other.replace(path)
            return result
        with patch("media_audit.hashlib.file_digest", replace):
            with self.assertRaisesRegex(ValueError, "modificado"):
                self.check_media(self.ref)

    def test_multiple_explicit_origins_and_shared_references(self):
        for root in self.roots:
            (root/"images/second.jpg").write_bytes(b"second")
        self.base = "https://example.org/ https://example.org/media https://example.org:8443/"
        result = self.check_media(self.ref, "https://example.org:8443/images/second.jpg",
                                  "https://example.org/images/second.jpg",
                                  "https://example.org:9000/images/second.jpg")
        self.assertEqual((result["checked"],result["other"]), (2,1))
        self.base += " https://user@example.org"
        with self.assertRaises(ValueError):
            self.check_media(self.ref)

    def test_unicode_copy_with_different_filename_encoding(self):
        folder = self.roots[1]/"images"
        (folder/"á b.jpg").rename(folder/"a\u0301 b.jpg")
        self.assertEqual(self.check_media(self.ref)["checked"],1)
        (folder/"a\u0301 b.jpg").write_bytes(b"xyz")
        self.assertEqual(self.check_media(self.ref)["changed"],1)

    def test_joint_media_approval_and_unmapped_history(self):
        from media_audit import joint_media
        stamp = "2026-01-01T00:00:00Z"
        alpha = dict(games=[dict(id="a", imageUrls=["https://alpha.invalid/images/%C3%A1%20b.jpg"])],
                     sessions=[], units=[])
        historical = dict(id="b", title="EF", imageUrls=[
            "https://beta.invalid/media/images/%C3%A1%20b.jpg",
            "https://beta.invalid/media/images/missing.jpg"])
        old = dict(items=[dict(type="game", id="b", deleted=False,
                               updatedAt=stamp, data=historical)])
        sources = [alpha, old, dict(items=[])]
        base = "https://beta.invalid/media/"
        result = joint_media(sources, *self.roots)
        self.assertEqual(result["bases"], ["https://alpha.invalid/"])
        self.assertEqual(result["historicos"]["other"], 2)
        self.assertEqual(result["candidatosSinAutorizar"], [base])
        self.assertEqual(result["comprobacionesCandidatos"][base]["missing_copy"], 1)
        with self.assertRaises(ValueError):
            joint_media(sources, *self.roots, approved=[base])
        historical["imageUrls"].pop()
        result = joint_media(sources, *self.roots, approved=[base])
        self.assertEqual(result["bases"], ["https://alpha.invalid/", base])
        self.assertEqual(result["historicos"]["checked"], 1)
        self.assertEqual(result["candidatosSinAutorizar"], [])
        with self.assertRaises(ValueError):
            joint_media(sources, *self.roots, approved=["https://unrelated.invalid/"])

    def test_joint_media_without_absolute_roots(self):
        from media_audit import joint_media
        alpha = dict(games=[dict(id="a", imageUrls=["images/á b.jpg"])], sessions=[], units=[])
        result = joint_media([alpha, dict(items=[]), dict(items=[])], *self.roots)
        self.assertEqual(result["bases"], [])
        self.assertEqual(result["alpha"]["checked"], 1)

    def test_discovery_rejects_credentials_and_unsafe_bases(self):
        from media_audit import discover_base
        for url in ("https://user:pass@alpha.invalid/images/a.jpg",
                    "https://alpha.invalid/../images/a.jpg",
                    "https://alpha.invalid/$VAR/images/a.jpg",
                    "https://alpha.invalid/not-media/a.jpg"):
            self.assertIsNone(discover_base(url))
