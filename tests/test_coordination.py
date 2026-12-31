"""Validate read-only replay decisions and the isolated Core exercises."""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

TESTS = Path(__file__).resolve().parent
FIXTURE = TESTS / "coordination"
sys.path.insert(0, str(TESTS.parent))
from cr01 import retry
from cr01.baseline import sha
from orca_run import completion_step, observe, reduce_run


RUN, TASK, DISPATCH = "run_0123456789ab", "task_123456789abc", "ctx_23456789abcd"
LATEST = dict(id=DISPATCH, run_id=RUN, task_id=TASK, status="completed")
PAYLOAD = dict(dispatchId=DISPATCH, taskId=TASK, outcome="succeeded")
MESSAGE = dict(type="worker_done", id="msg_333333333333", run_id=RUN, payload=json.dumps(PAYLOAD))


class ReceiptTests(unittest.TestCase):
    def test_replay_two_sanitized_native_reviews_once(self):
        # reviews.json retains only synthetic CR01 output facts from two completed reviews.
        # The envelopes, identities, repeated and late messages are injected here.
        with TemporaryDirectory() as temp:
            rows = Path(temp)
            retry.reset(rows)
            outcomes = []
            for review, name in zip(json.loads((FIXTURE / "reviews.json").read_bytes()), ("expected", "duplicate")):
                file = rows / (name + ".jsonl")
                self.assertEqual(sha(file.read_bytes()), review["sha256"])
                self.assertEqual(retry.check(file), review["observed"])
                self.assertEqual(review["unit"], {"passed": 9, "failed": 0, "skipped": 0})
                payload = dict(PAYLOAD, outcome=review["worker_done"])
                latest = dict(LATEST, status=review["dispatch"])
                handled = set()
                for event, expected in [(dict(MESSAGE, type="status"), "recover_run"),
                                        (dict(MESSAGE, payload=json.dumps(payload)), "inspect_result"),
                                        (MESSAGE, "recover_run")]:
                    step = completion_step(RUN, TASK, DISPATCH, event, latest=latest,
                                           candidate=review["sha256"], observed=sha(file.read_bytes()), handled=handled)
                    self.assertEqual(step["action"], expected)
                    if step["action"] == "inspect_result":
                        outcomes.append(review["exit"] == 0 and review["observed"]["ok"])
                        handled.add(event["id"])
            self.assertEqual(outcomes, [True, False])

    def test_new_message_cannot_revalidate_an_old_candidate(self):
        current, expired = sha(b"after repair"), sha(b"before repair")
        fresh = dict(MESSAGE, id="msg_444444444444")
        for digest, action in ((current, "inspect_result"), (expired, "recover_run")):
            step = completion_step(RUN, TASK, DISPATCH, fresh, latest=LATEST,
                                   candidate=current, observed=digest, handled={MESSAGE["id"]})
            self.assertEqual(step["action"], action)

    def test_repaired_entry_rejects_corrupt_prefix_before_appending(self):
        with TemporaryDirectory() as temp:
            work = Path(temp)
            retry.reset(work)
            output = work / "output.jsonl"
            for name, first_bad in (("duplicate", 51), ("mismatch", 73)):
                rows = (work / (name + ".jsonl")).read_bytes().splitlines(keepends=True)
                for count in (first_bad, 100):
                    with self.subTest(sample=name, rows=count):
                        bad = b"".join(rows[:count])
                        output.write_bytes(bad)
                        before = output.stat().st_mtime_ns
                        result = subprocess.run([sys.executable, "-B", FIXTURE / "resume.py", work, "0"],
                                                capture_output=True, timeout=15)
                        self.assertEqual(result.returncode, 1)
                        self.assertIn(b"input prefix", result.stderr)
                        self.assertEqual((output.read_bytes(), output.stat().st_mtime_ns), (bad, before))

    def test_uncertain_late_or_cancelled_events_only_reconcile(self):
        for overrides in (dict(latest=None), dict(latest=dict(LATEST, status="cancelled")),
                          dict(latest=dict(LATEST, id="ctx_000000000000")),
                          dict(observed=sha(b"older")), dict(candidate=None, observed=None),
                          dict(candidate="unknown", observed="unknown"), dict(message=dict(MESSAGE, id="invalid")),
                          dict(message=dict(MESSAGE, run_id="run_000000000000")),
                          dict(message=dict(MESSAGE, id=None)), dict(message=dict(MESSAGE, truncated=True)),
                          dict(message=dict(MESSAGE, payload=dict(PAYLOAD, run_id="other"))),
                          dict(message=dict(MESSAGE, payload=dict(PAYLOAD, truncated=True))),
                          dict(message=dict(MESSAGE, payload="{")), dict(message=dict(MESSAGE, payload={})),
                          dict(message=dict(MESSAGE, payload=dict(PAYLOAD, taskId="task_000000000000")))):
            data = dict(latest=LATEST, candidate=sha(b"current"), observed=sha(b"current"), handled=set(), message=MESSAGE)
            step = completion_step(RUN, TASK, DISPATCH, **{**data, **overrides})
            self.assertEqual(step["action"], "recover_run")

    def test_pending_questions_require_latest_scoped_dispatch(self):
        tasks = dict(runId=RUN, tasks=[dict(id=TASK, status="dispatched")])
        question = dict(id="msg_222222222222", questionStatus="pending", type="question", handled=True,
                        to="run:" + RUN, payload=json.dumps(dict(taskId=TASK, dispatchId=DISPATCH)))
        inbox = dict(messages=[question])
        current = dict(LATEST, status="running")

        def advice(answer, **flags):
            return reduce_run(RUN, [TASK], tasks, dict(inbox, **flags),
                              dispatch_lookup=lambda key: {"dispatch": answer})["action"]

        self.assertEqual(advice(current), "reply")
        for invalid in [None, LATEST, dict(current, run_id="other"), dict(current, id="ctx_000000000000")]:
            self.assertEqual(advice(invalid), "recover_run")
        for flag in ("nextCursor", "truncated", "hasMore", "error"):
            self.assertEqual(advice(current, **{flag: True}), "recover_run")

        for flags in (dict(truncated=True), dict(error="partial"), dict(run_id="other"),
                      dict(runId="other"), dict(payload=dict(PAYLOAD, hasMore=True)),
                      dict(payload=dict(PAYLOAD, runId="other"))):
            with self.subTest(flags=flags):
                self.assertEqual(advice(current, messages=[dict(question, **flags)]), "recover_run")

        def reply(result):
            return subprocess.CompletedProcess([], 0, json.dumps({"ok": True, "result": result}))

        with patch.dict(os.environ, ORCA_CLI_COMMAND=sys.executable), patch("orca_run.subprocess.run") as call:
            call.side_effect = [reply(tasks), reply(inbox), reply({"dispatch": current})]
            self.assertEqual(observe(RUN, [TASK])["action"], "reply")
            self.assertEqual(call.call_args.args[0][2:5], ["dispatch-show", "--task", TASK])
            call.side_effect = [reply(tasks), reply(inbox), subprocess.CalledProcessError(1, "private")]
            with self.assertRaisesRegex(ValueError, "^Orca read failed"):
                observe(RUN, [TASK])


@unittest.skipUnless(os.getenv("PYRAMID_REPO"), "set PYRAMID_REPO for isolated CLI exercises")
class CoordinationTests(unittest.TestCase):
    def exercise(self, script, *args):
        process = subprocess.run([sys.executable, "-B", FIXTURE / (script + ".py"), *args],
                                 capture_output=True, timeout=120, text=True)
        self.assertEqual(process.returncode, 0, process.stderr)
        self.assertNotRegex(process.stdout, r"GUARD-|CTX-|/Users/|/home/|/private/|/tmp/|msg_|ctx_|run_0")
        return json.loads(process.stdout)

    def test_core_roles_and_scoped_rollback(self):
        result = self.exercise("conflicts")
        self.assertEqual(result["capacities"], [1, 0, 0])
        self.assertEqual(result["workers_after_conflict"], 0)
        self.assertEqual(result["released"], ["TASK-101"])
        self.assertEqual(result["competing_owner"], "other")
        self.assertTrue(any("build/index" in reason for reason in result["serialized"]))

    def test_automatic_checks_recover_without_resending(self):
        cases = self.exercise("routed")["cases"]
        self.assertEqual({name: (row["checks"], row["audit"]) for name, row in cases.items()},
                         {"same": (1, "pass"), "denied": (1, "pending"), "offline": (2, "pass"),
                          "proof": (2, "pass"), "defect": (2, "pass"), "stale": (2, "pass"),
                          "waiting": (2, "pass")})
        self.assertEqual(cases["waiting"]["stages"][0]["attempts"], 0)
        self.assertEqual(cases["waiting"]["stages"][-1]["source"], "audit")
        self.assertTrue(cases["stale"]["stale_rejected"])
        self.assertEqual(cases["proof"]["executions"], 1)
        self.assertEqual(cases["defect"]["executions"], 2)

    def test_recovery_and_uninterrupted_paths_agree(self):
        normal, resumed = [self.exercise("replay", "--scenario", scenario) for scenario in ("join", "recovery")]
        for run in (normal, resumed):
            self.assertEqual(run["transport"], "scripted")
            self.assertEqual(run["reports_processed"], 2)
            self.assertEqual(run["assignments"], 2)
            self.assertEqual(list(run["merged"].values()), [1, 1])
            self.assertEqual(run["decisions"].count("joint_review"), 3)
            rows = run["timeline"]
            before, after = [e for e in rows if e["event"] == "joint query"]
            self.assertNotEqual(before["candidate"], after["candidate"])
            self.assertEqual(before["restart"]["duplicates"], ["050"])
            self.assertTrue(after["passed"])
            self.assertEqual([(e["node"], e["result"]) for e in rows if e["event"] == "audit"], [
                ("TASK-101", "pass"), ("TASK-102", "pass"), ("GATE-290", "fail"),
                ("TASK-102", "pass"), ("GATE-290", "pass"), ("OUTCOME-010", "pass"), ("INTENT-CR01", "pass")])
        draft, = [e for e in resumed["timeline"] if e["event"] == "draft rechecked"]
        self.assertEqual(resumed["merged"][draft["unmerged"]], 1)
        self.assertEqual(normal["merged"], resumed["merged"])
        self.assertEqual(normal["timeline"][-1]["candidate"], resumed["timeline"][-1]["candidate"])


if __name__ == "__main__":
    unittest.main()
