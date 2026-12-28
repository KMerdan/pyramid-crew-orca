"""Run the same intake on reviewed Core revisions with different advertised abilities."""
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile


ROOT = Path(__file__).resolve().parents[1]
# Both are labelled 5.3.0. Only the kit's release pin belongs in the ZIP.
PROFILES = {
    "e94b34743fa6ce362fbbdea22edcb3a017ad20e6": (True, False),
    "99c77d3e3eb65c9d00f9dd2f4f4ca91dffc07ecd": (False, True),
}


def exercise(runtime, folder):
    project = folder / "sample"
    project.mkdir()
    py = [sys.executable, "-B"]
    subprocess.run([*py, str(runtime / "scripts/pyramid.py"), "create",
                    "--project", str(project), "--actor", "example-owner",
                    "--plan", str(runtime / "assets/example-plan.json"), "--json"],
                   cwd=folder, check=True, capture_output=True,
                   env={**os.environ, "PYRAMID_USAGE": "off"})

    def snapshot():
        return {p: (p.stat().st_mtime_ns, p.read_bytes() if p.is_file() else None)
                for p in project.rglob("*")}

    before = snapshot()
    raw = subprocess.check_output([*py, str(ROOT / "crew_check.py"), "--project", str(project),
                                   "--runtime", str(runtime), "--json"], cwd=folder, text=True)
    if before != snapshot():
        raise AssertionError("The preview changed project files.")
    return json.loads(raw)


@unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO to a full Core checkout")
class CoreProfiles(unittest.TestCase):
    def test_identity_and_coverage_discovery_across_same_version(self):
        for revision, (identity, planning) in PROFILES.items():
            with self.subTest(commit=revision), tempfile.TemporaryDirectory() as tmp:
                folder = Path(tmp)
                payload = subprocess.check_output(
                    ["git", "--no-replace-objects", "archive", "--format=zip",
                     revision, "plugins/pyramid-task"], cwd=os.environ["PYRAMID_REPO"])
                with zipfile.ZipFile(io.BytesIO(payload)) as archive:
                    archive.extractall(folder)
                runtime = folder / "plugins/pyramid-task"
                meta = json.loads((runtime / ".codex-plugin/plugin.json").read_bytes())
                self.assertEqual(meta["version"], "5.3.0")
                result = exercise(runtime, folder)
                self.assertEqual(result["identity_observation"],
                                 "verified_live" if identity else "unsupported")
                flags = result["advertised"]
                self.assertEqual(flags["inspect --identity"], identity)
                self.assertEqual(flags["models run --coverage-gate"], planning)
                self.assertFalse(flags["coverage --collect"])
                self.assertEqual(result["worker_ceiling"], 0)
                self.assertNotRegex(json.dumps(result), "GUARD-|example-owner|CTX-")


if __name__ == "__main__":
    unittest.main()
