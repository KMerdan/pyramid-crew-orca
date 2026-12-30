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
from crew_check import _restrict_handoff, capabilities, preview
from core_profile import live_identity, rule_view, routing
from tools.package_crew import bundle
from orca_run import reduce_run


class PreviewTests(unittest.TestCase):
    def setUp(self):
        context = {"id": "CTX-ONE", "plan_id": "PLAN-001", "plan_revision": 1, "graph_version": 3}
        self.rows = {
            "validate": dict(valid=True, project_format_version=3),
            "--status": dict(schema="pyramid-status-v1", lifecycle="active", focus={"ready": False},
                             closure_ready=False, working=[], paused=[], title="confidential"),
            "--continuation": dict(schema="pyramid-continuation-v1", nodes=[]),
            "--summary": dict(schema="pyramid-summary-v1", lifecycle={"status": "active"},
                              pending_audits=["GATE-1"], ready=["TASK-1", "TASK-2", "TASK-3", "TASK-4"],
                              closure_ready=False, summary={"availability": {"ready": 4}}),
            "--parallel-ready": dict(schema="pyramid-parallel-frontier-v1", max_agents=3,
                                     candidate_count=4, groups=[
                dict(task_ids=["TASK-1", "TASK-2"], recommended_subagents=1,
                     isolation="separate-worktrees", join_gate="GATE-1", tasks=[dict(claim_guard="confidential")]),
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

    def test_local_capacity_is_conditional_and_headless_handoff_always_stops(self):
        row = preview(self.query, 3, 2)
        _restrict_handoff(row, has_head=True, compared=False)
        self.assertEqual((row["first_group"], row["worker_ceiling"]), (["TASK-1", "TASK-2"], 1))
        self.assertTrue(row["handoff"]["requires_original_root"])
        self.assertIn("original root", row["advice"])
        self.assertEqual(row["advice"], row["handoff"]["reason"])
        for action in ("parallel", "serial", "review", "joint_review", "confirm_scope", "assign_existing"):
            for compared in (True, False):
                row = preview(self.query, 3, 2)
                row["handoff"]["action"] = action
                _restrict_handoff(row, has_head=False, compared=compared)
                self.assertEqual(row["worker_ceiling"], 0)
                self.assertEqual(row["handoff"]["action"], "resolve_hold")
                self.assertEqual(row["handoff"]["targets"], [])
                self.assertIn("head.json", row["advice"])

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
        self.rows["--summary"]["context"]["graph_version"] += 1
        with self.assertRaises(ValueError):
            preview(self.query, 3, 3)

    def test_coordinator_processes_reports_and_questions_before_new_work(self):
        run, key, dispatch = "run_abcdef123456", "task_112233aabbcc", "ctx_112233aabbcc"
        completed = {"id": key, "status": "completed", "title": "confidential"}
        tasks = {"runId": run, "tasks": [completed]}
        result = reduce_run(run, [], tasks, {"messages": []})
        prior = preview(self.query, 3, 3, run_step=result)
        self.assertEqual(prior["handoff"]["action"], "inspect_result")
        self.assertEqual(prior["worker_ceiling"], 0)
        self.assertEqual(preview(self.query, 3, 3, run_step=result), prior)
        self.assertNotIn("confidential", json.dumps(prior))
        completed.update(status="dispatched", dispatchId=dispatch)
        inbox = {"messages": [{"type": "question", "to": "run:" + run, "questionStatus": "pending",
                               "payload": {"taskId": key, "dispatchId": dispatch}, "handled": True}]}
        result = reduce_run(run, [], tasks, inbox)
        self.assertEqual(preview(self.query, 3, 3, run_step=result)["handoff"]["action"], "reply")

    def test_saved_obligation_outranks_an_existing_ready_task(self):
        self.rows["--summary"]["summary"]["availability"]["implemented"] = 1
        result = preview(self.query, 3, 3, run_step={"action": "assign_existing"})
        self.assertEqual(result["handoff"]["action"], "recover_batch")
        self.assertEqual(result["worker_ceiling"], 0)
        self.assertEqual(result["first_group"], [])

    def test_unverified_siblings_reuse_valid_proof_without_skipping_audit(self):
        self.rows["--summary"]["summary"]["availability"]["implemented"] = 2
        def node_query(op, *args):
            if op != "inspect" or args[0] != "--status" or args[1].startswith("--"):
                return self.query(op, *args)
            node = args[1]
            return dict(context=self.rows["validate"]["context"], schema="pyramid-node-status-v1",
                        focus={"target": node, "ready": True, "blockers": [], "refresh_inspection_ids": []},
                        execution="implemented", verification="pending", omitted={}, holds=[], setup_blockers=[],
                        diagnoses=[{"reason": "proof_gap"}], evidence=[{"action": action[node]}])

        action = {"LEFT": "blocked", "RIGHT": "reuse"}
        def next_step():
            return preview(node_query, 3, 3, batch=["LEFT", "RIGHT"])["handoff"]

        result = next_step()
        self.assertEqual((result["action"], result["targets"], result["owner"]),
                         ("review", ["RIGHT"], "independent_reviewer"))
        action["RIGHT"] = "refresh"
        self.assertEqual(next_step()["action"], "collect_proof")
        action["RIGHT"] = "unknown"
        self.assertEqual(next_step()["action"], "resolve_hold")
        with self.assertRaises(ValueError):
            preview(node_query, 3, 3, batch=["LEFT", "LEFT"])

    def test_schema_matches_handoff_actions(self):
        import ast
        values = set()
        for name in ("crew_check.py", "handoffs.py", "orca_run.py"):
            tree = ast.parse((ROOT / name).read_text(encoding="utf-8"))
            for n in ast.walk(tree):
                if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in ("step", "_action"):
                    values.add(n.args[0].value)
        schema = json.loads((ROOT / "schemas/handoff.schema.json").read_bytes())
        self.assertEqual(values, set(schema["properties"]["action"]["enum"]))
        row = preview(self.query, 3, 2)["handoff"]
        self.assertEqual(set(row), set(schema["required"]))
        self.assertEqual(row["action"], "parallel")

    def test_identity_requires_a_verified_live_observation_even_on_cli_success(self):
        row = dict(schema="pyramid-identity-observation-v1", guard="GUARD-PRIVATE",
                   role="live", authority="reference_only", status="verified")
        self.assertEqual(live_identity(lambda *_: row)["guard"], row["guard"])
        for patch in ({"role": "snapshot"}, {"status": "unverified"}, {"guard": None}):
            with self.assertRaises(ValueError):
                live_identity(lambda *_: {**row, **patch})

    def test_missing_rules_conflicts_and_route_mismatches_stop(self):
        context = self.rows["validate"]["context"]
        rule = {"id": "RULE-1", "authority": "mandatory", "unresolved": []}
        state = {"rules": {"records": {"RULE-1": [rule]}}}
        view = dict(schema="pyramid-rule-view-v1", context=context, unrecorded=[], conflicts=[],
                    rules=[dict(rule, in_force=True, source_status="same")])
        self.assertEqual(rule_view(lambda *_: view, context, state)["mandatory"], 1)
        for changed in ({"context": {}}, {"rules": []}, {"conflicts": [{"controlling": None}]},
                        {"unrecorded": [{"id": "RULE-2"}]}, {"rules": [dict(view["rules"][0], authority="observed")]}):
            with self.assertRaises(ValueError):
                rule_view(lambda *_: {**view, **changed}, context, state)
        plan = {"model_policy": {"host": "codex", "roles": {"execute": "a", "check": "b"}}}
        packet = dict(schema="agent-task-v1", task="TASK-1", context=context,
                      model_route={"host": "codex", "role": "execute", "model": "c"},
                      audit_model_route={"host": "codex", "role": "check", "model": "b"})
        with self.assertRaisesRegex(ValueError, "model route"):
            routing(lambda *_: packet, context, plan, preview(self.query, 3, 3))

    def test_existing_assignment_does_not_override_missing_core_candidate(self):
        self.rows["--summary"]["ready"] = []
        self.rows["--parallel-ready"].update(groups=[], candidate_count=0)
        row = preview(self.query, 3, 2, run_step={"action": "assign_existing"})
        self.assertEqual(row["handoff"]["action"], "reconcile_batch")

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
                     "--json", *args], cwd=folder, text=True, env={**os.environ, "ORCA_CLI_COMMAND": ""})
                self.assertEqual(before, stamps())
                self.assertNotRegex(output, r"GUARD-|CTX-|private-owner|private project")
                return json.loads(output)

            parallel = run("--isolated-writers", "2")
            self.assertEqual(parallel["first_group"], ["CONTRACT-102", "RESEARCH-101"])
            self.assertEqual(parallel["worker_ceiling"], 1)
            self.assertNotIn("run_observation", parallel)
            held = run("--isolated-writers", "2", "--run", "run_abcdef123456")
            self.assertEqual(held["first_group"], parallel["first_group"])
            self.assertEqual(held["run_observation"], "not_read")
            self.assertEqual(held["worker_ceiling"], 0)
            self.assertEqual(held["handoff"]["action"], "resolve_hold")
            self.assertEqual(held["handoff"]["targets"], [])
            self.assertEqual(parallel["continuity"], "not_compared")
            self.assertTrue(parallel["handoff"]["requires_original_root"])
            self.assertIn("original root", parallel["advice"])
            result = run("--capacity", "2", "--occupied", "1", "--isolated-writers", "2")
            self.assertEqual(result["candidates"], 2)
            self.assertEqual(result["first_group"], [])
            self.assertEqual(result["slots_including_coordinator"], 1)
            self.assertEqual(result["worker_ceiling"], 0)
            self.assertFalse(result["advertised"]["inspect --identity"])
            self.assertTrue(result["advertised"]["models pending-checks"])


if __name__ == "__main__":
    unittest.main()
