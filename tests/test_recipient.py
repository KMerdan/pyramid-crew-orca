"""Rehearse the documented separate-copy upgrade. There is no live Orca import here."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.verify_copy import TEXT, compare


def digest_tree(folder):
    return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in folder.rglob("*") if p.is_file()}


class RecipientTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(prefix="crew-recipient-")
        self.addCleanup(folder.cleanup)
        self.box = Path(folder.name)
        self.copy = self.box / "new" / "bot"
        for name in TEXT:
            path = self.copy / name
            path.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / "bot" / name, path)

    def test_separate_recipient_and_missing_truncated_or_extra_files(self):
        self.assertEqual(len(TEXT), 9)
        self.assertTrue(compare(self.copy)["documents_match"])
        (self.copy / TEXT[0]).unlink()
        (self.copy / TEXT[2]).write_text("only a name", encoding="utf-8")
        (self.copy / "unexpected").mkdir()
        (self.copy / "unexpected/ignore-me").write_text("not part of the template")
        result = compare(self.copy)
        self.assertFalse(result["documents_match"])
        self.assertEqual(result["missing"], ["SOUL.md"])
        self.assertEqual(result["changed"], [TEXT[2].as_posix()])
        self.assertEqual(result["unexpected_count"], 1)
        self.assertNotIn("unexpected/ignore-me", json.dumps(result))
        self.assertNotIn("only a name", json.dumps(result))

    def test_cannot_validate_the_publisher_against_itself_or_follow_a_link(self):
        with self.assertRaises(ValueError):
            compare(ROOT / "bot")
        path = self.copy / "skills"
        shutil.rmtree(path)
        path.symlink_to(ROOT / "bot/skills", target_is_directory=True)
        with self.assertRaises(ValueError):
            compare(self.copy)

    def test_independent_copy_preserves_edited_profile_and_active_assignment(self):
        original = self.box / "original"
        shutil.copytree(self.copy, original / "bot")
        (original / "bot/SOUL.md").write_text("Local role and policy", encoding="utf-8")
        settings = {"agent": "local-choice", "binding": "pinned", "open_owner": "original-chat"}
        (original / "settings.json").write_text(json.dumps(settings), encoding="utf-8")
        before = digest_tree(original)
        code = ROOT / "tools/verify_copy.py"
        for folder, status in [(self.copy, 0), (original / "bot", 1), (self.copy, 0)]:
            result = subprocess.run([sys.executable, "-B", code, folder], cwd=self.box,
                                    capture_output=True, text=True, timeout=15)
            self.assertEqual(result.returncode, status, result.stderr)
            self.assertEqual(json.loads(result.stdout)["documents_match"], status == 0)
        self.assertEqual(digest_tree(original), before)
        self.assertFalse((self.copy.parent / "settings.json").exists())
        self.assertEqual(json.loads((original / "settings.json").read_text()), settings)
