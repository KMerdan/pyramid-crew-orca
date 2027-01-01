"""Exercise the optional viewer without host credentials, a daemon or an installed plugin."""
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from test_core_profiles import MAIN, ROOT, private_env, runtime, snapshot
from crew_view import approved, workspace_digest
from tools.package_view import package


def briefing(view, alias):
    return {
        "basis": view["basis"], "as_of": view["as_of"], "chat": f"Import {alias}", "run": f"Run {alias}",
        "goal": "Resume the import", "criteria": ["All 100 IDs match exactly once."],
        "members": [{"name": f"Check {alias}", "role": "Reviewer", "state": "waiting",
                     "node": "TASK-101", "task": f"Review {alias}", "dispatch": "Attempt 1"}],
        "approval": {"status": "pending", "source": f"Owner {alias}", "decision": f"Confirm scope {alias}"},
        "handoff": {"from": f"Check {alias}", "to": "Orchestrator", "action": f"Answer question {alias}"},
        "question": f"Confirm the input for {alias}?", "conclusion": f"Evidence {alias}",
        "scope": [{"node": "TASK-101", "label": f"import-{alias}.py"}],
    }


def orca_row(project, alias):
    key = "wt2:local:fixture-" + alias
    return {"path": str(project), "hostId": "local", "repoId": "fixture", "id": f"fixture::{project}",
            "identity": {"key": key, "executionHostId": "local"},
            "address": {"environment": "local", "worktree": "identity:" + key}}


def worktree_show(row):
    return json.dumps({"ok": True, "result": {"worktree": row}})


class SummaryTests(unittest.TestCase):
    def test_frame_identity_is_bound_to_the_local_path_and_host(self):
        project = Path("/synthetic/A")
        row = orca_row(project, "A")

        def digest(data):
            return workspace_digest(worktree_show(data).encode(), project)

        self.assertEqual(digest(row), sha256(b"identity:wt2:local:fixture-A").hexdigest())
        for patch in ({"repoId": "", "id": "::/synthetic/A"}, {"path": "/synthetic/B"}, {"id": "fixture::/synthetic/B"}, {"hostId": "ssh:other"},
                      {"identity": orca_row(project, "B")["identity"]},
                      {"address": {"environment": "local", "worktree": row["id"]}}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                digest({**row, **patch})

    def test_package_holds_only_reviewed_runtime_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            stage = Path(tmp) / "plugin"
            package(stage)
            manifest = json.loads((stage / "orca-plugin.json").read_bytes())
            # Orca derives the publisher, so a local copy never replaces the installed one.
            self.assertNotIn("publisher", manifest)
            self.assertEqual((manifest["id"], manifest["version"]), ("pyramid-crew-view", "0.4.0"))
            self.assertEqual(manifest["license"], "Apache-2.0")
            editor, = manifest["contributes"]["customEditors"]
            panel, = manifest["contributes"]["panels"]
            self.assertEqual(editor["entry"], "view/index.html")
            self.assertEqual(editor["extensions"], [".crew.json"])
            fixed = {"orca-plugin.json", "LICENSE", "README.md", "core_reader.py", "core_profile.py", "crew_check.py", "handoffs.py", "orca_run.py",
                     "crew_board.py", editor["entry"], "view/view.js",
                     "view/snapshot.js", "view/style.css", manifest["icon"], manifest["cover"]["path"],
                     *(shot["path"] for shot in manifest["screenshots"])}
            staged = {p.relative_to(stage).as_posix() for p in stage.rglob("*") if p.is_file()}
            self.assertLessEqual(fixed | {manifest["main"], panel["entry"]}, staged)
            for name in staged - fixed:
                self.assertRegex(name, r"^(panel/[\w/.-]+\.(ts|css|html)|bot/skills/pyramid-crew/[\w/.-]+\.md)$")
                self.assertNotRegex(name, r"\.(test|d)\.ts$")
            for name in staged:
                source = ROOT / ("marketplace/README.md" if name == "README.md" else name)
                self.assertEqual((stage / name).read_bytes(), source.read_bytes())
            with self.assertRaises(FileExistsError):
                package(stage)

    def test_access_is_exactly_what_the_owner_reviews(self):
        plugin = json.loads((ROOT / "orca-plugin.json").read_text())
        self.assertEqual(plugin["execution"], "trusted-worker")
        self.assertEqual([c["kind"] for c in plugin["capabilities"]],
                         ["workspace:read", "workspace:write", "agent:read", "agent:launch", "storage:own", "settings:own"])
        self.assertEqual(set(plugin["contributes"]), {"panels", "customEditors", "events", "settings"})

    def test_snapshot_editor_stays_document_only(self):
        source = "\n".join(path.read_text() for path in (ROOT / "view").glob("*.js"))
        self.assertNotRegex(source, r"applyEdit|setViewState|innerHTML|localStorage|fetch\(|agents\.list|plugin\.request")

    def test_summary_binds_redacted_notes_to_selected_nodes_and_basis(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "summary.json"
            basis = "a" * 64
            row = briefing({"basis": basis, "as_of": "2022-01-01T00:00:00Z"}, "A")
            path.write_text(json.dumps(row))
            self.assertEqual(approved(path, basis, ["TASK-101"]), row)
            for patch in (
                {"basis": "b" * 64}, {"chat": "run_abcdef012345"}, {"log": "private"},
                {"conclusion": "GUARD-secret"}, {"goal": "/home/private"}, {"as_of": "2100-01-01T00:00:00Z"},
                {"members": row["members"] * 2}, {"members": []},
                {"scope": [{"node": "TASK-102", "label": "wrong"}]}, {"run": None},
            ):
                with self.subTest(patch=patch), self.assertRaises(ValueError):
                    path.write_text(json.dumps({**row, **patch}))
                    approved(path, basis, ["TASK-101"])
            path.write_text('{"run": null,' + json.dumps(row)[1:])
            with self.assertRaises(ValueError):
                approved(path, basis, ["TASK-101"])


@unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO for linked-worktree integration")
class LinkedViews(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.env = {**private_env(self.root), "GIT_ALLOW_PROTOCOL": "file"}
        self.plugin = runtime(MAIN, self.root)
        self.repo = self.root / "fixture.git"
        # Only the temporary repository owns these two linked worktrees.
        # Borrow existing objects locally so the test never fetches a remote.
        self.git("clone", "--bare", "--shared", "--single-branch", "--no-tags", "--quiet",
                 Path(os.environ["PYRAMID_REPO"]).resolve(), self.repo)

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, env=self.env, check=True, capture_output=True)

    def core(self, project, *args):
        return json.loads(subprocess.check_output(
            [sys.executable, "-B", self.plugin / "scripts/pyramid.py", *args, "--project", project, "--json"],
            cwd=self.root, env=self.env))

    def setup_case(self, alias):
        project = self.root / alias
        self.git("-C", self.repo, "worktree", "add", "--no-checkout", "--detach", project, "HEAD")
        self.core(project, "create", "--plan", ROOT / "tests/cr01/plan.json", "--actor", "private-lead")
        prior = self.root / (alias + ".prior.json")
        task, = self.core(project, "inspect", "--ready")["tasks"]
        assignment = ["--node", "TASK-101", "--actor", "private-lead"]
        taken = self.core(project, "take", *assignment, "--expected-guard", task["mutation_guard"])["packet"]
        data = f'# candidate {alias}\n'.encode()
        (project / "retry.py").write_bytes(data)
        if alias == "B":
            result = self.root / "result.json"
            result.write_text(json.dumps({
                "schema": "agent-result-v1", "task": "TASK-101", "outcome": "implemented",
                "changed_files": ["retry.py"], "checks": [], "discovered_risks": [], "suggested_graph_changes": [],
                "acceptance_evidence": [{"criterion": criterion["id"], "result": "passed",
                                         "reference": "fixture:synthetic-report"}
                                        for criterion in taken["acceptance_criteria"]],
            }))
            self.core(project, "update", *assignment, "--expected-guard", taken["mutation_guards"]["task"],
                      "--status", "implemented", "--result", result)
        # The recorded owner is part of the binding. Capture the authorized
        # prior after the assignment, before switching either workspace.
        record = self.core(project, "inspect", "--identity")
        self.assertEqual(record["identities"]["checkout"]["kind"], "linked")
        prior.write_text(json.dumps(record))
        return dict(project=project, prior=prior, workspace=orca_row(project, alias), candidate=sha256(data).hexdigest())

    def read(self, project, prior, workspace, candidate, summary=None, invalid=False):
        before = snapshot(self.root)
        result = subprocess.run(
            [sys.executable, "-B", ROOT / "crew_view.py", "--runtime", self.plugin, "--project", project,
             "--prior", prior, "--worktree-stdin", "--candidate", candidate, "--node", "TASK-101",
             *(["--summary", summary] if summary else [])], cwd=self.root, env=self.env, capture_output=True,
            text=True, input=worktree_show(workspace), timeout=40)
        self.assertEqual(snapshot(self.root), before)
        self.assertNotRegex(result.stdout + result.stderr, r"/Users/|/tmp/|/home/|private-|GUARD-|CTX-")
        self.assertEqual(result.returncode, int(invalid), result.stdout or result.stderr)
        if invalid:
            self.assertEqual(result.stdout, "")
            return
        view = json.loads(result.stdout)
        schema = json.loads((ROOT / "schemas/collaboration.schema.json").read_bytes())
        self.assertEqual(set(view), set(schema["required"]))
        self.assertEqual(view["schema"], schema["properties"]["schema"]["const"])
        return view

    def test_proof_gap_stays_pending_until_fresh_evidence(self):
        case = self.setup_case("B")
        project = case["project"]
        node = "TASK-101"

        def audit(verdict, check):
            path = self.root / "audit.json"
            path.write_text(json.dumps({
                "schema": "audit-result-v1", "target": node, "result": verdict, "checks": [check],
                "affected_claims": [node], "recommended_action": "block" if verdict == "fail" else "advance",
            }))
            current = self.core(project, "inspect", "--audit-readiness", node)
            return self.core(project, "audit", "--node", node, "--actor", "reviewer", "--result", verdict,
                             "--evidence", path, "--expected-guard", current["audit_guard"])["status"]

        self.assertFalse(self.read(**case)["tasks"][0]["proof_gap"])
        pending = audit("fail", dict(id="query", result="failed", evidence=["fixture:missing-query"],
                                     failure_class="proof_gap", criterion="AC-101-01", source="public query",
                                     missing_facts=["restart result"], resume_when="Supply the restart query."))
        self.assertEqual(pending, "pending")
        row = self.read(**case)["tasks"][0]
        self.assertEqual((row["execution"], row["verification"], row["proof_gap"]), ("implemented", "pending", True))
        self.assertEqual(audit("pass", dict(id="query", result="passed", evidence=["fixture:restart-query"])), "pass")
        row = self.read(**case)["tasks"][0]
        self.assertEqual((row["verification"], row["proof_gap"]), ("passed", False))

    def test_late_report_and_read_only_switching(self):
        a, b = (self.setup_case(alias) for alias in "AB")
        self.assertNotEqual(a["candidate"], b["candidate"])
        cases = {}
        for alias, case in zip("AB", (a, b)):
            base = self.read(**case)
            self.assertIsNone(base["summary"])
            notes = self.root / (alias + ".json")
            notes.write_text(json.dumps(briefing(base, alias)))
            case["summary"] = notes
            view = self.read(**case)
            self.assertEqual(view["basis"], base["basis"])
            self.assertEqual(view["tasks"][0]["id"], "TASK-101")
            self.assertEqual(view["tasks"][0]["claimed"], alias == "A")
            self.assertEqual(view["tasks"][0]["execution"], "working" if alias == "A" else "implemented")
            cases[alias] = {"workspace": case["workspace"]["address"]["worktree"], "view": view}
        self.assertNotEqual(cases["A"]["view"]["location"], cases["B"]["view"]["location"])
        for key in ("summary", "candidate", "prior", "workspace"):
            self.read(**{**b, key: a[key]}, invalid=True)

        # Optional browser stage uses the exact two snapshots while both real
        # worktrees exist. Their paths stay in this process's temporary directory.
        if os.environ.get("CREW_BROWSER") == "1":
            fixture = self.root / "cases.json"
            fixture.write_text(json.dumps(cases))
            before = snapshot(self.root)
            subprocess.run(["node", "--test", ROOT / "tests/view.mjs"], cwd=self.root,
                           env={**os.environ, "CREW_CASES": str(fixture)}, check=True, timeout=90)
            self.assertEqual(snapshot(self.root), before)

        # Without any view or optional observer, both owners can still inspect
        # their original tasks and A can continue after a second round-trip.
        self.assertEqual(self.read(**a)["basis"], cases["A"]["view"]["basis"])
        for alias, case in zip("AB", (a, b)):
            task = self.core(case["project"], "inspect", "--node", "TASK-101")
            self.assertEqual(task["execution"], cases[alias]["view"]["tasks"][0]["execution"])
            self.assertEqual(task["verification"], "unverified" if alias == "A" else "pending")
            self.assertEqual(sha256((case["project"] / "retry.py").read_bytes()).hexdigest(), case["candidate"])


if __name__ == "__main__":
    unittest.main()
