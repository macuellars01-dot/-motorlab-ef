import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class Inventory(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.folders = [self.root / name for name in ("images","videos")]
        for folder in self.folders:
            folder.mkdir()
        self.item = self.folders[0] / "privado ñ.jpg"
        self.item.write_bytes(b"abc")
        self.script = (Path(__file__).resolve().parents[1]/"scripts/original-media.py").read_text()
        self.original = self.run_script().stdout

    def run_script(self, raw=None):
        cmd = [sys.executable,"-IB","-c",self.script]
        if raw is not None:
            cmd.append("--verify")
        result = subprocess.run(cmd+self.folders, input=raw, capture_output=True, text=True)
        if raw is not None:
            self.assertNotIn("privado",result.stderr+result.stdout)
        return result

    def test_exact_and_same_size_change(self):
        self.assertEqual(self.run_script(self.original).returncode,0)
        self.item.write_bytes(b"xyz")
        result = self.run_script(self.original)
        self.assertNotEqual(result.returncode,0)
        self.assertEqual(json.loads(result.stdout)["images"]["changed"],1)

    def test_moved_empty_and_symlink(self):
        moved = self.folders[1]/self.item.name
        self.item.rename(moved)
        moved.write_bytes(b"")
        result = self.run_script(self.original)
        self.assertNotEqual(result.returncode,0)
        counts = json.loads(result.stdout)
        self.assertEqual(counts["images"]["missing"],1)
        self.assertEqual(counts["videos"]["extra"],1)
        self.assertEqual(counts["videos"]["empty"],1)
        self.item.symlink_to(moved)
        self.assertNotEqual(self.run_script(self.original).returncode,0)

    def test_invalid_or_duplicate(self):
        data = json.loads(self.original)
        data["images"] *= 2
        for raw in [json.dumps(data),'{}','{"images":[],"videos":[],"videos":[]}', 'incomplete']:
            self.assertNotEqual(self.run_script(raw).returncode,0)
