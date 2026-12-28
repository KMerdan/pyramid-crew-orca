"""Staffing preview, runtime discovery and non-mutation checks."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from crew_check import capabilities, live_identity, preview
from tools.package_crew import bundle


class PreviewTests(unittest.TestCase):
    def setUp(self):
        context = {"id": "CTX-ONE", "plan_id": "PLAN-001", "plan_revision": 1, "graph_version": 3}
        self.rows = {
            "validate": dict(valid=True, project_format_version=3),
            "--status": dict(schema="pyramid-status-v1", lifecycle="active", focus={"ready": False},
                             closure_ready=False, working=[], paused=[], title="confidential"),
            "--continuation": dict(schema="pyramid-continuation-v1", nodes=[]),
            "--pending-audits": dict(schema="pyramid-query-v1", query="pending-audits",
                                     nodes=[{"availability": "locked", "audit_guard": "confidential"}]),
            "--parallel-ready": dict(schema="pyramid-parallel-frontier-v1", max_agents=3,
                                     candidate_count=4, groups=[
                dict(task_ids=["TASK-1", "TASK-2"], recommended_subagents=1,
                     isolation="separate-worktrees", tasks=[dict(claim_guard="confidential")]),
                dict(task_ids=["TASK-3", "TASK-4"], recommended_subagents=1,
                     isolation="shared-read-only")]),
        }
        for row in self.rows.values():
            row["context"] = dict(context)

    def query(self, op, *args):
        if op == "validate":
            return self.rows[op]
        self.assertEqual(op, "inspect")
        return self.rows[args[0]]

    def test_first_group_only_no_sensitive_fields_or_forward_scheduling(self):
        result = preview(self.query, 3, 0)
        self.assertEqual(result["first_group"], ["TASK-1", "TASK-2"])
        self.assertEqual(result["worker_ceiling"], 0)
        self.assertNotIn("confidential", json.dumps(result))
        self.assertEqual(preview(self.query, 3, 2)["worker_ceiling"], 1)
        self.rows["--parallel-ready"]["groups"][0]["isolation"] = "shared-read-only"
        self.assertEqual(preview(self.query, 3, 0)["worker_ceiling"], 1)

    def test_reconcile_before_parallel_work(self):
        self.rows["--continuation"]["nodes"] = [{"owner": "confidential"}]
        result = preview(self.query, 3, 3)
        self.assertEqual(result["first_group"], [])
        self.assertEqual(result["worker_ceiling"], 0)
        self.assertNotIn("confidential", json.dumps(result))

    def test_invalid_project_changed_context_and_bad_budget_stop(self):
        self.rows["validate"]["valid"] = False
        with self.assertRaises(ValueError):
            preview(self.query, 3, 3)
        self.rows["validate"]["valid"] = True
        with self.assertRaises(ValueError):
            preview(self.query, 2, 3)
        self.rows["--pending-audits"]["context"]["graph_version"] += 1
        with self.assertRaises(ValueError):
            preview(self.query, 3, 3)

    def test_identity_requires_a_verified_live_observation_even_on_cli_success(self):
        row = dict(schema="pyramid-identity-observation-v1", guard="GUARD-PRIVATE",
                   role="live", authority="reference_only", status="verified")
        self.assertEqual(live_identity(lambda *_: row), row["guard"])
        for patch in ({"role": "snapshot"}, {"status": "unverified"}, {"guard": None}):
            with self.assertRaises(ValueError):
                live_identity(lambda *_: {**row, **patch})

    def test_capabilities_from_help_only(self):
        def help_only(*args):
            self.assertEqual(args[-1], "--help")
            return {(): "{coverage,models,inspect}", ("inspect",): "--rules --snapshot --identity",
                    ("models",): "{reselect,activity}", ("models", "run"): "--coverage-gate",
                    ("coverage",): "--collect"}[args[:-1]]

        result = capabilities(help_only)
        self.assertTrue(result["models reselect"])
        self.assertTrue(result["coverage --collect"])
        self.assertTrue(result["inspect --snapshot"])
        self.assertFalse(result["models pending-checks"])

    def test_missing_project_or_no_slots_stop(self):
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp) / "private-project"
            for options in [[], ["--occupied", "2", "--capacity", "2"]]:
                result = subprocess.run([sys.executable, "-B", str(ROOT / "crew_check.py"),
                                         "--project", str(project), *options], capture_output=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(project.exists())
                self.assertNotIn(b"private-project", result.stderr)

    @unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO for CLI integration")
    def test_pinned_core_read_only_and_occupied_slots(self):
        with tempfile.TemporaryDirectory(prefix="Crew preview ") as tmp:
            folder = Path(tmp)
            project = folder / "private project"
            project.mkdir()
            bundle(folder / "kit.zip", Path(os.environ["PYRAMID_REPO"]).expanduser())
            with zipfile.ZipFile(folder / "kit.zip") as archive:
                archive.extractall(folder)
            kit = folder / "Pyramid-Crew"
            rt = kit / "pyramid-task"
            # Move the shared proof to the joint audit so two nodes can start together.
            plan = json.loads((rt / "assets/example-plan.json").read_bytes())
            plan["edges"] = [e for e in plan["edges"]
                             if (e["from"], e["to"]) != ("CONTRACT-102", "RESEARCH-101")]
            plan["edges"].append({"from": "GATE-290", "to": "RESEARCH-101",
                                  "type": "validation-requires"})
            next(n for n in plan["nodes"] if n["id"] == "CONTRACT-102")["wave"] = 0
            draft = folder / "parallel.json"
            draft.write_text(json.dumps(plan), encoding="utf-8")
            subprocess.run([sys.executable, "-B", str(rt / "scripts/pyramid.py"), "create",
                            "--actor", "private-owner", "--project", str(project), "--plan",
                            str(draft), "--json"], check=True,
                           capture_output=True, cwd=folder, env={**os.environ, "PYRAMID_USAGE": "off"})

            def stamps():
                return {p: p.stat().st_mtime_ns for p in project.rglob("*")}

            before = stamps()
            def run(*args):
                output = subprocess.check_output(
                    [sys.executable, "-B", str(kit / "crew_check.py"), "--project", str(project),
                     "--json", *args], cwd=folder, text=True)
                self.assertEqual(before, stamps())
                self.assertNotRegex(output, r"GUARD-|CTX-|private-owner|private project")
                return json.loads(output)

            parallel = run("--isolated-writers", "2")
            self.assertEqual(parallel["first_group"], ["CONTRACT-102", "RESEARCH-101"])
            self.assertEqual(parallel["worker_ceiling"], 1)
            result = run("--capacity", "2", "--occupied", "1", "--isolated-writers", "2")
            self.assertEqual(result["candidates"], 2)
            self.assertEqual(result["first_group"], [])
            self.assertEqual(result["slots_including_coordinator"], 1)
            self.assertEqual(result["worker_ceiling"], 0)
            self.assertFalse(result["advertised"]["inspect --identity"])
            self.assertTrue(result["advertised"]["models pending-checks"])


if __name__ == "__main__":
    unittest.main()
