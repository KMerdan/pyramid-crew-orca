"""Test the portable kit without Orca, model access or a live Pyramid project."""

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
from prepare import install_teams
from tools.package_crew import TEMPLATE, bundle


class PackageTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="Crew tests ")
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name).resolve()

    def prepare(self, source, *args):
        return subprocess.run(
            [sys.executable, "-B", str(source / "prepare.py"), *args],
            cwd=self.folder, capture_output=True, encoding="utf-8",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )

    def test_missing_runtime_does_not_install_presets(self):
        result = self.prepare(ROOT, "--runtime", ".", "--teams", ".", "--agent", "codex")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("--runtime", result.stderr)
        self.assertFalse((self.folder / ".agents").exists())

    def test_agent_selection_repeat_install_and_conflict(self):
        install_teams(self.folder, "claude")
        directory = self.folder / ".agents" / "teams"
        modes = {"plan": "team", "investigate": "swarm", "verify": "delegation",
                 "retrospective": "delegation"}
        for name, mode in modes.items():
            team = json.loads((directory / f"pyramid-{name}.team.json").read_bytes())
            self.assertEqual(team["mode"], mode)
            self.assertEqual(team["version"], 1)
            self.assertLessEqual(len(team["roles"]), team["maxMembers"])
            self.assertEqual(team["maxMembers"], 2)
            self.assertFalse(team.get("autoApprove"))
            for role in [team["lead"], *team["roles"]]:
                self.assertEqual(role["agent"], "claude")
                self.assertNotIn("model", role)
        install_teams(self.folder, "claude")
        first = directory / "pyramid-plan.team.json"
        last = directory / "pyramid-verify.team.json"
        first.unlink()
        last.write_text('{"custom": true}', encoding="utf-8")
        with self.assertRaises(ValueError):
            install_teams(self.folder, "claude")
        self.assertFalse(first.exists())
        self.assertEqual(json.loads(last.read_bytes()), {"custom": True})

    def test_selected_presets_can_mix_agents_without_pinning_models(self):
        install_teams(self.folder, "codex", ["verify"], ["lead=claude", "behavior=claude"])
        folder = self.folder / ".agents" / "teams"
        self.assertEqual([p.name for p in folder.iterdir()], ["pyramid-verify.team.json"])
        team = json.loads((folder / "pyramid-verify.team.json").read_bytes())
        self.assertEqual(team["lead"]["agent"], "claude")
        self.assertEqual({r["name"]: r["agent"] for r in team["roles"]},
                         {"behavior": "claude", "integration": "codex"})
        install_teams(self.folder, "codex", ["retrospective"], ["usage=claude"])
        self.assertEqual(len(list(folder.iterdir())), 2)

    def test_reject_typo_or_ambiguous_assignment_before_install(self):
        for assignments in (["usage=claude"], ["behavior=x", "behavior=y"], ["lead=../bad"]):
            with self.assertRaises(ValueError):
                install_teams(self.folder, "codex", ["verify"], assignments)
        self.assertFalse((self.folder / ".agents").exists())

    def test_refuse_linked_directory(self):
        outside = self.folder / "elsewhere"
        outside.mkdir()
        try:
            (self.folder / ".agents").symlink_to(outside, target_is_directory=True)
        except OSError:
            self.skipTest("Directory links unavailable")
        with self.assertRaises(ValueError):
            install_teams(self.folder, "codex")
        self.assertEqual(list(outside.iterdir()), [])

    @unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO to test the offline ZIP")
    def test_reproducible_bundle_runs_outside_the_checkout(self):
        repo = Path(os.environ["PYRAMID_REPO"]).expanduser()
        first = self.folder / "one.zip"
        second = self.folder / "two.zip"
        bundle(first, repo)
        bundle(second, repo)
        self.assertEqual(first.read_bytes(), second.read_bytes())
        with zipfile.ZipFile(first) as archive:
            for item in archive.namelist():
                self.assertTrue(item.startswith("Pyramid-Crew/"))
                self.assertFalse({".git", ".pyramid", "__pycache__", "bot.json", "MEMORY.md",
                                  ".env", "tests"}.intersection(Path(item).parts), item)
            archive.extractall(self.folder)
        root = self.folder / "Pyramid-Crew"
        runtime = root / "pyramid-task"
        self.assertEqual((root / "LICENSE").read_bytes(), (ROOT / "LICENSE").read_bytes())
        self.assertIn("Apache License", (root / "LICENSE").read_text(encoding="utf-8"))
        self.assertIn("MIT License", (runtime / "LICENSE").read_text(encoding="utf-8"))
        metadata = json.loads((runtime / ".codex-plugin" / "plugin.json").read_bytes())
        self.assertEqual(metadata["version"], "5.3.0")
        for name in TEMPLATE:
            self.assertEqual((root / name).read_bytes(), (ROOT / name).read_bytes())
        # The portable kit must resolve each translated guide and diagram offline.
        for name in ("README.md", "README.zh-CN.md", "README.en.md", "CLI.md"):
            guide = (root / name).read_text(encoding="utf-8")
            for link in re.findall(r"\]\(([^)]+)\)", guide):
                if not link.startswith(("https://", "#")):
                    self.assertTrue((root / link.split("#", 1)[0]).exists(), (name, link))
        result = self.prepare(root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("RESEARCH-101", result.stdout)
        self.assertIn(str(runtime), result.stdout)
        self.assertFalse((self.folder / ".agents").exists())
        explicit = self.prepare(ROOT, "--runtime", "Pyramid-Crew/pyramid-task",
                                "--teams", ".", "--agent", "codex")
        self.assertEqual(explicit.returncode, 0, explicit.stderr)
        self.assertEqual(len(list((self.folder / ".agents/teams").glob("*.team.json"))), 4)
        self.assertFalse(list(self.folder.rglob(".pyramid")))


if __name__ == "__main__":
    unittest.main()
