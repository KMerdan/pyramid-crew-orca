"""从独立进程和公开查询验证 CR01，不导入被测模块。"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().with_name("retry.py")
EXPECTED = [{"id": f"{i:03}", "value": f"SEED-{i:03}"} for i in range(1, 101)]


class RetryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name) / "cr01"
        self.cli("reset")

    def cli(self, *args, code=0):
        process = subprocess.run([sys.executable, "-B", SCRIPT, "--work", self.work, *args],
                                 capture_output=True, timeout=15)
        self.assertEqual(process.returncode, code, (args, process.stdout, process.stderr))
        if args[0] == "query" or code in (2, 75):
            return process.stdout
        return json.loads(process.stdout)

    def rows(self):
        return [json.loads(data) for data in self.cli("query").splitlines()]

    def test_clean_and_reset(self):
        self.assertEqual(self.rows(), [])
        self.assertEqual(self.cli("run"), {"before": 0, "written": 100, "count": 100})
        self.assertEqual(self.rows(), EXPECTED)
        self.assertTrue(self.cli("check")["ok"])
        self.cli("reset")
        self.assertEqual(self.rows(), [])

    def test_restart_and_retry_again(self):
        self.cli("run", "--stop-after", "50", code=75)
        self.assertEqual(self.rows(), EXPECTED[:50])
        partial = self.cli("check", code=1)
        self.assertFalse(partial["ok"])
        self.assertEqual(partial["missing"], [row["id"] for row in EXPECTED[50:]])
        self.assertEqual(self.cli("run"), {"before": 50, "written": 50, "count": 100})
        self.assertEqual(self.rows(), EXPECTED)
        self.assertTrue(self.cli("check")["ok"])
        before = (self.work / "output.jsonl").stat()
        self.assertEqual(self.cli("run"), {"before": 100, "written": 0, "count": 100})
        after = (self.work / "output.jsonl").stat()
        self.assertEqual((before.st_ino, before.st_mtime_ns), (after.st_ino, after.st_mtime_ns))
        self.assertEqual(self.rows(), EXPECTED)
        self.assertTrue(self.cli("check")["ok"])

    def test_two_processes_retry_the_same_prefix(self):
        self.cli("run", "--stop-after", "50", code=75)
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(self.cli, ["run", "run"]))
        self.assertEqual(sorted(row["written"] for row in results), [0, 50])
        self.assertEqual(self.rows(), EXPECTED)

    def test_same_count_lost_and_repeated(self):
        bad = self.work / "duplicate.jsonl"
        rows = [json.loads(data) for data in bad.read_bytes().splitlines()]
        self.assertEqual(len(rows), 100)
        self.assertEqual(rows, EXPECTED[:50] + [EXPECTED[49]] + EXPECTED[51:])
        result = self.cli("check", bad, code=1)
        self.assertEqual(result, {"count": 100, "ok": False, "missing": ["051"],
                                  "duplicates": ["050"], "mismatched": [],
                                  "unexpected": [], "malformed_lines": []})

    def test_wrong_value(self):
        result = self.cli("check", self.work / "mismatch.jsonl", code=1)
        self.assertEqual(result, {"count": 100, "ok": False, "missing": [],
                                  "duplicates": [], "mismatched": ["073"],
                                  "unexpected": [], "malformed_lines": []})

    def test_bad_id_duplicate_key_invalid_json_and_extra_field(self):
        rows = (self.work / "expected.jsonl").read_bytes().splitlines()
        rows[:4] = [b'{"id":"101","value":"SEED-101"}', b'{"id":"002","id":"002","value":"SEED-002"}',
                    b'{', b'{"id":"004","value":"SEED-004","extra":0}']
        candidate = self.work.parent / "corrupt.jsonl"
        candidate.write_bytes(b"\n".join(rows))
        result = self.cli("check", candidate, code=1)
        self.assertEqual(result, {"count": 100, "ok": False, "missing": ["001", "002", "003"],
                                  "duplicates": [], "mismatched": ["004"],
                                  "unexpected": ["101"], "malformed_lines": [2, 3]})

    def test_prefix_corruption_is_not_replayed_or_repaired(self):
        self.cli("run", "--stop-after", "3", code=75)
        output = self.work / "output.jsonl"
        damaged = output.read_bytes()[:-2]
        output.write_bytes(damaged)
        self.cli("run", code=2)
        self.assertEqual(output.read_bytes(), damaged)

    def test_input_changed(self):
        (self.work / "input.jsonl").write_bytes(b"")
        self.cli("run", code=2)
        self.assertEqual(self.rows(), [])

    def test_reset_rejects_foreign_files_and_links(self):
        sentinel = self.work / "other"
        sentinel.write_bytes(b"keep")
        self.cli("reset", code=2)
        self.assertEqual(sentinel.read_bytes(), b"keep")
        target = sentinel.rename(self.work.parent / "other")
        output = self.work / "output.jsonl"
        output.unlink()
        output.symlink_to(target)
        self.cli("reset", code=2)
        self.cli("run", code=2)
        self.assertEqual(target.read_bytes(), b"keep")


if __name__ == "__main__":
    unittest.main()
