"""Portable role parity and a real, disposable claim/recovery round trip."""

import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from tools.package_crew import PYRAMID_REV, TEMPLATE, bundle

SKILL = ROOT / "bot" / "skills" / "pyramid-crew"


class WorkflowTests(unittest.TestCase):
    def test_link_contains_all_role_instructions(self):
        planning = (SKILL / "references/planning.md").read_text(encoding="utf-8")
        for file in (ROOT / "teams").glob("*.team.json"):
            with self.subTest(preset=file.name):
                team = json.loads(file.read_bytes())
                self.assertIn(team["name"] + " · " + team["mode"].title(), planning)
                self.assertIn(team["goal"], planning)
                for role in team["roles"]:
                    self.assertIn(role["instructions"], planning)

    def test_native_copy_is_self_contained(self):
        documents = {p for p in (ROOT / "bot").rglob("*.md")}
        self.assertEqual(documents, {ROOT / name for name in TEMPLATE
                                    if name.startswith("bot/") and name.endswith(".md")})
        self.assertEqual(len(documents), 9)
        # Check the combined preview as well as individual documents. Preserve headroom
        # for line numbers and filenames in the native From a link dialog.
        self.assertLessEqual(sum(p.stat().st_size for p in documents if p.name != 'SOUL.md'), 29000)
        for path in documents:
            # Leave room for Orca's copy preview. Large files can show only a name.
            self.assertLessEqual(path.stat().st_size, 6000, str(path))
            data = path.read_text(encoding="utf-8")
            self.assertNotRegex(data, r"(?i)\b(?:ensemble|agent-team)\b")
            self.assertNotRegex(data, r"/Users/|/home/|[A-Za-z]:\\Users\\|Pyramid Director")
            for link in re.findall(r"\]\(([^)]+)\)", data):
                target = (path.parent / link.split("#")[0]).resolve()
                self.assertIn(target, documents)

    def test_portable_crew_covers_the_native_wake_protocol(self):
        guide = (SKILL / "references/orca.md").read_text(encoding="utf-8")
        for keyword in ("worker_done", "--pending-questions", "dispatch-show", "--run ID", "No polling"):
            self.assertIn(keyword, guide)
        self.assertIn("## Wake loop", guide)

    def test_pins_and_install_instructions_agree(self):
        note = (ROOT / "SETUP-NOTE.md").read_text(encoding="utf-8")
        self.assertLessEqual(len(note), 2000)
        for label in note.splitlines()[0].split(" · "):
            self.assertIn(label, (SKILL / "SKILL.md").read_text(encoding="utf-8"))
        self.assertIn(PYRAMID_REV, (ROOT / ".github/workflows/compatibility.yml").read_text())
        self.assertRegex((ROOT / "README.md").read_text(encoding="utf-8"),
                         r"https://share\.orca\.dev/bots/share/[A-Za-z0-9_-]+")

    @unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO for live CLI tests")
    def test_serial_intake_and_guarded_recovery(self):
        with tempfile.TemporaryDirectory(prefix="Crew claim ") as tmp:
            folder = Path(tmp)
            project = folder / "isolated project"
            project.mkdir()
            bundle(folder / "crew.zip", Path(os.environ["PYRAMID_REPO"]).expanduser())
            with zipfile.ZipFile(folder / "crew.zip") as archive:
                archive.extractall(folder)
            runtime = folder / "Pyramid-Crew/pyramid-task"

            def run(*args, rejected=False):
                result = subprocess.run(
                    [sys.executable, "-B", str(runtime / "scripts/pyramid.py"), *args,
                     "--project", str(project), "--json"],
                    cwd=project, text=True, capture_output=True, encoding="utf-8",
                    env={**os.environ, "PYRAMID_USAGE": "off", "PYTHONIOENCODING": "utf-8"},
                )
                if rejected:
                    self.assertNotEqual(result.returncode, 0)
                    return
                self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
                return json.loads(result.stdout)

            run("create", "--actor", "lead", "--plan", str(runtime / "assets/example-plan.json"))
            run("doctor")
            self.assertTrue(run("validate")["valid"])
            before = run("inspect", "--status")
            self.assertFalse(run("inspect", "--continuation")["nodes"])
            ready = run("inspect", "--ready")["tasks"]
            self.assertEqual(len(ready), 1)
            frontier = run("inspect", "--parallel-ready", "--max-agents", "3")
            self.assertEqual(frontier["groups"], [])
            self.assertEqual(frontier["graph_version"], before["graph_version"])
            task = ready[0]
            actor = ["--node", task["id"], "--actor", "lead"]
            initial = task["mutation_guards"]["task"]
            packet = run("take", *actor, "--expected-guard", initial)["packet"]
            fresh = packet["mutation_guards"]["task"]
            self.assertNotEqual(initial, fresh)
            release = ["update", *actor, "--status", "release", "--expected-guard"]
            run(*release, initial, rejected=True)
            active = run("inspect", "--continuation")["nodes"]
            self.assertEqual([(n["node"], n["owner"]) for n in active], [(task["id"], "lead")])
            run(*release, fresh)
            self.assertFalse(run("inspect", "--continuation")["nodes"])
            self.assertEqual(run("inspect", "--ready")["tasks"][0]["id"], task["id"])
            self.assertTrue(run("validate")["valid"])


if __name__ == "__main__":
    unittest.main()
