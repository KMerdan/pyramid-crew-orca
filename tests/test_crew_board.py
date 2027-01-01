"""The sidebar's Pyramid facts: states, fixed problem codes and untouched projects."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import crew_board
from tests.test_core_profiles import EARLY_32, MAIN, RELEASE, private_env, runtime, snapshot

CONTEXT = {"id": "CTX-ONE", "plan_id": "PLAN-001", "plan_revision": 1, "graph_version": 3}


def binding(nodes, **replies):
    """nodes: (id, kind, execution, verification, Core's live list or None)."""
    lists = {name: [n[0] for n in nodes if n[4] == name] for name in ("ready", "working", "paused", "blocked")}
    rows = {
        "validate": {"valid": True},
        "--summary": {**lists, "pending_audits": [n[0] for n in nodes if n[1] == "audit" and n[3] != "passed"]},
        "--status": {"lifecycle": "active", "closure_ready": False, "focus": None,
                     "progress": dict(implemented=0, executable=len(nodes), verified=0, primary=len(nodes), gates=1)},
        "--parallel-ready": {"groups": [], "serial_tasks": []},
        "--blocked": {"nodes": [{"id": n[0], "availability": "locked"} for n in nodes if n[4] == "blocked"]},
    }
    for key, value in replies.items():
        rows["--" + key.replace("_", "-")].update(value)
    for row in rows.values():
        row.setdefault("context", CONTEXT)
    return SimpleNamespace(
        project=Path("/p"), fingerprint=(Path("/r"),),
        plan={"title": "T", "intent": {"statement": "G"}, "nodes": [
            dict(id=n[0], title=n[0].title(), kind=n[1], wave=i, level=1, selection="primary")
            for i, n in enumerate(nodes)]},
        state={"nodes": {n[0]: dict(execution=n[2], verification=n[3], owner="private-owner") for n in nodes}},
        query=lambda *args: rows[args[0] if args[0] == "validate" else args[1]])


class Facts(unittest.TestCase):
    def test_core_lists_decide_and_implemented_is_not_verified(self):
        nodes = [("A", "contract", "implemented", "passed", None), ("B", "implementation", "implemented", "pending", None),
                 ("C", "integration", "needs-rework", "failed", "ready"), ("D", "research", "working", "unverified", "working"),
                 ("E", "risk-control", "paused", "unverified", "paused"), ("F", "implementation", "planned", "unverified", "blocked"),
                 ("G", "audit", "planned", "unverified", "ready"), ("O", "outcome", "planned", "unverified", None),
                 # Ready in the stored graph, held by a live rule: Core's answer wins.
                 ("H", "implementation", "planned", "unverified", "blocked")]
        result = crew_board.facts(binding(nodes, blocked={"nodes": [
            {"id": "F", "availability": "locked"}, {"id": "H", "availability": "blocked", "mutation_guard": "GUARD-X"}]}), 3)
        self.assertEqual({t["id"]: (t["state"], t["stage"], t["claimed"]) for t in result["tasks"]}, {
            "A": ("verified", "plan", False), "B": ("awaiting-check", "execute", False),
            "C": ("needs-rework", "execute", False), "D": ("working", "advise", True),
            "E": ("paused", "execute", True), "F": ("blocked", "execute", False),
            "G": ("ready", "check", False), "H": ("blocked", "execute", False)})
        self.assertEqual(result["blockers"], ["H"])
        self.assertEqual(result["checkable"], ["B", "G"])
        self.assertNotRegex(json.dumps(result), "GUARD-|private-owner")

    def test_group_order_and_ready_outcome_are_kept(self):
        groups = [dict(task_ids=["Z", "A"], join_gate="G", isolation="separate-worktrees", tasks=[{"claim_guard": "GUARD-X"}]),
                  dict(task_ids=["M", "B"], join_gate=None, isolation="shared-read-only")]
        result = crew_board.facts(binding(
            [("A", "research", "planned", "unverified", "ready")],
            parallel_ready={"groups": groups, "serial_tasks": [{"task": "Y"}, {"task": "C"}]},
            status={"focus": {"target": "OUTCOME-1", "ready": True}}), 3)
        self.assertEqual([g["ids"] for g in result["groups"]], [["Z", "A"], ["M", "B"]])
        self.assertEqual(result["groups"][0]["joinGate"], "G")
        self.assertEqual(result["serial"], ["Y", "C"])
        self.assertEqual(result["checkable"], ["OUTCOME-1"])
        self.assertNotIn("GUARD-", json.dumps(result))

    def test_finished_intent_offers_no_work(self):
        result = crew_board.facts(binding(
            [("A", "research", "planned", "unverified", "ready")], status={"lifecycle": "completed"},
            parallel_ready={"serial_tasks": [{"task": "A"}]}), 3)
        self.assertEqual((result["groups"], result["serial"], result["checkable"]), ([], [], []))

    def test_changed_context_and_unlisted_task_stop(self):
        nodes = [("A", "research", "planned", "unverified", "ready")]
        with self.assertRaisesRegex(ValueError, "^Project or runtime changed"):
            crew_board.facts(binding(nodes, summary={"context": {**CONTEXT, "graph_version": 4}}), 3)
        with self.assertRaises(ValueError):
            crew_board.facts(binding([("A", "research", "planned", "unverified", None)]), 3)

    def test_models_are_recorded_or_unknown(self):
        roles = dict(plan="a", execute="b", check="c", advise="d")
        self.assertEqual(crew_board.models({"model_policy": {"host": "claude", "roles": roles, "resolved": {}}}),
                         {"host": "claude", "roles": roles})
        for policy in (None, {}, {"host": "other", "roles": roles}, {"host": "codex", "roles": {"plan": "a"}},
                       {"host": "codex", "roles": {**roles, "check": " "}}):
            self.assertIsNone(crew_board.models({"model_policy": policy}))

    def test_reasons_still_match_the_reader(self):
        source = (ROOT / "core_reader.py").read_text(encoding="utf-8")
        for text in crew_board.REASONS:
            self.assertIn(f'ValueError("{text}', source)


@unittest.skipUnless(os.environ.get("PYRAMID_REPO"), "set PYRAMID_REPO to a full Core checkout")
class RealCore(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.plugins = {key: runtime(key, Path(tmp.name) / key) for key in (MAIN, RELEASE, EARLY_32)}

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.box = Path(tmp.name).resolve()
        self.env = private_env(self.box)
        self.project = self.box / "private project"
        self.project.mkdir()

    def core(self, revision, *args):
        return json.loads(subprocess.check_output(
            [sys.executable, "-B", self.plugins[revision] / "scripts/pyramid.py", *args,
             "--project", self.project, "--json"], env=self.env, cwd=self.box))

    def create(self, revision=MAIN):
        self.core(revision, "create", "--actor", "private-planner", "--plan",
                  self.plugins[revision] / "assets/example-plan.json")

    def board(self, plugin=None, slots=3):
        """Every read leaves bytes, timestamps and inodes of the whole box as they were."""
        before = snapshot(self.box)
        reply = subprocess.run(
            [sys.executable, "-E", "-s", "-B", ROOT / "crew_board.py", "--project", self.project, "--runtime",
             plugin or self.plugins[MAIN], "--slots", str(slots)],
            cwd=ROOT, env=self.env, capture_output=True, text=True, timeout=40)
        self.assertEqual(before, snapshot(self.box))
        self.assertEqual((reply.returncode, reply.stderr), (0, ""))
        self.assertNotRegex(reply.stdout, "GUARD-|private-planner|Traceback")
        return json.loads(reply.stdout)

    def problem(self, code, **options):
        self.assertEqual(self.board(**options), {"state": "unreadable", "problem": code})

    def test_ready_then_claimed(self):
        self.create()
        facts = self.board()["facts"]
        self.assertEqual({t["id"]: t["state"] for t in facts["tasks"]}, {
            "RESEARCH-101": "ready", "CONTRACT-102": "blocked", "TASK-201": "blocked", "GATE-290": "blocked"})
        self.assertEqual((facts["serial"], facts["blockers"], facts["checkable"]), (["RESEARCH-101"], [], []))
        self.assertEqual(facts["pendingAudits"], ["GATE-290"])
        self.assertEqual(facts["progress"], dict(implemented=0, executable=4, verified=0, primary=6))
        self.assertIsNone(facts["models"])
        self.assertEqual(Path(facts["root"]), self.project)
        self.core(MAIN, "take", "--node", "RESEARCH-101", "--actor", "private-planner")
        facts = self.board()["facts"]
        self.assertEqual([(t["state"], t["claimed"]) for t in facts["tasks"]][0], ("working", True))
        self.assertEqual(facts["serial"], [])

    def test_recorded_models_come_from_the_binding(self):
        subprocess.run([sys.executable, "-B", ROOT / "tests/routed_fixture.py", self.plugins[MAIN], self.project, "create"],
                       env=self.env, cwd=self.box, check=True, capture_output=True)
        self.assertEqual(self.board()["facts"]["models"],
                         {"host": "codex", "roles": dict(plan="a", execute="b", check="c", advise="d")})

    def test_older_project_reads_with_either_supported_core(self):
        self.create(EARLY_32)
        for plugin in (MAIN, RELEASE):
            self.assertEqual(self.board(self.plugins[plugin])["state"], "ready")

    def test_each_problem_has_its_code(self):
        self.assertEqual(self.board(), {"state": "none"})
        meta = self.project / ".pyramid"
        meta.mkdir()
        self.assertEqual(self.board(), {"state": "none"})
        (meta / "plan.json").write_text("{}")
        self.problem("core-unsupported")
        (meta / "plan.json").unlink()
        meta.rmdir()
        self.create()
        self.problem("core-missing", plugin=self.box / "absent")
        self.problem("core-missing", plugin=self.project)
        self.problem("core-unsupported", plugin=self.plugins[RELEASE])
        self.problem("core-unsupported", plugin=self.plugins[EARLY_32])
        (meta / "state.json").write_text("private-planner")
        self.problem("core-unreadable")

    @unittest.skipIf(os.name == "nt", "POSIX locks")
    def test_a_writer_holding_the_project_reads_as_changed(self):
        import fcntl
        self.create()
        with open(self.project / ".pyramid/lock", "rb") as handle:
            fcntl.flock(handle, fcntl.LOCK_EX)
            self.problem("core-changed")
        self.assertEqual(self.board()["state"], "ready")


if __name__ == "__main__":
    unittest.main()
