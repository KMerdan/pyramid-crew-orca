"""Exercise handoffs against the portable Core CLI with disposable, synthetic evidence."""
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
from tools.package_crew import bundle


NODE = "RESEARCH-101"
CRITERION = "AC-101-01"


@unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO for CLI integration")
class NativeRoundTrip(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="Crew handoff ")
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)
        self.project = self.folder / "private project"
        self.project.mkdir()
        bundle(self.folder / "kit.zip", Path(os.environ["PYRAMID_REPO"]).expanduser())
        with zipfile.ZipFile(self.folder / "kit.zip") as archive:
            archive.extractall(self.folder)
        self.kit = self.folder / "Pyramid-Crew"
        self.core("create", "--actor", "private-lead", "--plan",
                  str(self.kit / "pyramid-task/assets/example-plan.json"))
        self.implement()

    def invoke(self, script, *args):
        result = subprocess.run(
            [sys.executable, "-B", str(self.kit / script), *args, "--project", str(self.project), "--json"],
            cwd=self.folder, capture_output=True, text=True, encoding="utf-8",
            env={**os.environ, "PYRAMID_USAGE": "off", "PYTHONIOENCODING": "utf-8"},
        )
        self.assertEqual(result.returncode, 0, result.stderr or result.stdout)
        return result.stdout

    def core(self, *args):
        return json.loads(self.invoke("pyramid-task/scripts/pyramid.py", *args))

    def implement(self, node=NODE):
        task, = self.core("inspect", "--ready")["tasks"]
        self.assertEqual(task["id"], node)
        actor = ["--node", node, "--actor", "private-author"]
        packet = self.core("take", *actor, "--expected-guard", task["mutation_guards"]["task"])["packet"]
        criteria = [row["id"] for row in packet["acceptance_criteria"]]
        result = self.folder / "result.json"
        result.write_text(json.dumps({
            "schema": "agent-result-v1", "task": node, "outcome": "implemented",
            "changed_files": [], "checks": [], "discovered_risks": [], "suggested_graph_changes": [],
            "acceptance_evidence": [{"criterion": criterion, "result": "passed",
                                     "reference": "fixture:author-note"} for criterion in criteria],
        }), encoding="utf-8")
        self.core("update", *actor, "--expected-guard", packet["mutation_guards"]["task"],
                  "--status", "implemented", "--result", str(result))

    def audit(self, failure=None, *, node=NODE):
        readiness = self.core("inspect", "--audit-readiness", node)
        self.assertTrue(readiness["ready"])
        check = {"id": "CHECK-1", "result": "passed", "evidence": ["fixture:fresh-reference"]}
        if failure:
            check.update(result="failed", evidence=["fixture:initial-observation"],
                         failure_class=failure, criterion=CRITERION, source="fixture:review",
                         missing_facts=["Source reference"] if failure == "proof_gap" else [],
                         resume_when="The compatibility note matches the schema and cites its source.")
        verdict = "fail" if failure else "pass"
        evidence = self.folder / "audit.json"
        evidence.write_text(json.dumps({"schema": "audit-result-v1", "target": node,
                                        "result": verdict, "checks": [check]}), encoding="utf-8")
        self.core("audit", "--node", node, "--actor", "private-reviewer", "--result", verdict,
                  "--expected-guard", readiness["audit_guard"], "--evidence", str(evidence))

    def action(self, *batch, join=None):
        def snapshot():
            return {p: (p.stat().st_mtime_ns, p.read_bytes() if p.is_file() else None)
                    for p in self.project.rglob("*")}

        before = snapshot()
        args = [arg for node in batch for arg in ("--batch", node)]
        if join:
            args.extend(["--join", join])
        output = self.invoke("crew_check.py", *args)
        self.assertEqual(before, snapshot())
        self.assertNotRegex(output, r"GUARD-|CTX-|private-|private project")
        return json.loads(output)["handoff"]["action"]

    def test_missing_proof_keeps_implementation_until_fresh_review(self):
        self.assertEqual(self.action(), "recover_batch")
        self.assertEqual(self.action(NODE), "review")
        self.audit("proof_gap")
        self.assertEqual(self.action(NODE), "collect_proof")
        self.assertEqual(self.core("inspect", "--ready")["tasks"], [])
        self.audit()
        task, = self.core("inspect", "--ready")["tasks"]
        self.assertEqual(task["id"], "CONTRACT-102")
        self.assertEqual(self.action(NODE), "serial")

    def test_saved_join_needs_both_execution_and_independent_review(self):
        self.audit()
        self.implement("CONTRACT-102")
        self.audit(node="CONTRACT-102")
        batch = [NODE, "CONTRACT-102"]
        gate = "GATE-290"
        self.assertEqual(self.action(*batch, join=gate), "advance_prerequisite")
        self.implement("TASK-201")
        self.audit(node="TASK-201")
        self.assertEqual(self.action(*batch, join=gate), "run_join")
        self.implement(gate)
        self.assertEqual(self.action(*batch, join=gate), "joint_review")
        self.audit(node=gate)
        self.assertEqual(self.action(*batch, join=gate), "joint_review")  # the enclosing outcome
        self.assertFalse(self.core("inspect", "--summary")["closure_ready"])

    def test_defect_reopens_only_the_author_task(self):
        self.audit("implementation_defect")
        self.assertEqual(self.action(NODE), "repair")
        task, = self.core("inspect", "--ready")["tasks"]
        self.assertEqual((task["id"], task["availability"]), (NODE, "needs-rework"))
        # The previous diagnosis remains visible until a fresh audit supersedes it.
        self.implement()
        self.assertEqual(self.action(NODE), "review")


if __name__ == "__main__":
    unittest.main()
