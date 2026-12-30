"""Synthetic Orca receipts only. No installed CLI or real sessions are needed."""

import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from orca_run import observe, reduce_run


RUN = "run_abcdef123456"
A, B = "task_111111111111", "task_a067fe69d8bc"
CTX = "ctx_8b6ba7e91d82"


def task(key, status, **kwargs):
    return {"id": key, "status": status, "title": "private", **kwargs}


class RunTests(unittest.TestCase):
    def setUp(self):
        self.rows = [task(A, "dispatched", dispatchId=CTX, assignee="term_private"),
                     task(B, "completed", result="private failed test")]
        self.messages = []

    def advice(self, *watch):
        result = reduce_run(RUN, list(watch), {"runId": RUN, "tasks": self.rows},
                            {"messages": self.messages})
        self.assertNotRegex(json.dumps(result), "private|term_|ctx_|msg_|run_")
        if result:
            self.assertEqual(result["owner"], "coordinator")
        return result

    def test_reports_precede_wait_and_history_can_be_excluded(self):
        self.assertEqual(self.advice()["action"], "inspect_result")
        self.assertEqual(self.advice()["targets"], [B])
        self.assertEqual(self.advice(A)["action"], "wait_for_worker")
        self.assertEqual(self.advice(B)["action"], "recover_run")
        self.rows[1] = task(B, "ready")
        self.assertEqual(self.advice()["action"], "assign_existing")
        self.assertEqual(self.advice(A)["action"], "recover_run")
        self.rows.clear()
        self.assertEqual(self.advice(), {})
        self.assertEqual(self.advice(B)["action"], "recover_run")

    def test_history_cannot_mask_a_returned_report_or_authorize_a_retry(self):
        self.rows[0] = task(A, "failed")
        result = self.advice(B)
        self.assertEqual(result["action"], "inspect_result")
        self.assertIn("earlier failures", result["reason"])
        self.rows[1] = task(B, "ready")
        self.assertEqual(self.advice(B)["action"], "recover_run")
        self.rows = [task(B, "dispatched")]
        self.assertEqual(self.advice(B)["action"], "recover_run")

    def test_pending_question_even_if_already_read(self):
        self.messages.append({"id": "msg_9e2f9355ad3c", "type": "question", "to": "run:" + RUN,
                              "body": "private", "from": "term_private", "handled": True,
                              "questionStatus": "pending", "payload": {"taskId": A, "dispatchId": CTX}})
        self.assertEqual(self.advice()["action"], "reply")
        self.assertEqual(self.advice()["targets"], [A])
        self.messages[0]["payload"]["dispatchId"] = "ctx_111111111111"
        self.assertEqual(self.advice()["action"], "recover_run")
        self.messages[0]["to"] = "run:run_bbbbbbbbbbbb"
        with self.assertRaises(ValueError):
            self.advice()

    def test_unknown_failed_duplicate_or_ambiguous_work_prevents_assignment(self):
        for row in [task(A, "failed"), task(A, "unknown"), task(A, "ready", dispatchId=CTX),
                    task(B, "completed"), task("private", "completed"), {}, None]:
            self.rows[0] = row
            self.assertEqual(self.advice()["action"], "recover_run")

    @patch.dict(os.environ, ORCA_CLI_COMMAND=sys.executable)
    @patch("orca_run.subprocess.run")
    def test_only_two_scoped_reads_from_disposable_directory(self, invoke):
        def reply(result):
            return subprocess.CompletedProcess([], 0, json.dumps({"ok": True, "result": result}))
        invoke.side_effect = [reply({"tasks": self.rows, "runId": RUN}), reply({"messages": []})]
        self.assertEqual(observe(RUN, [A])["action"], "wait_for_worker")
        self.assertEqual(invoke.call_count, 2)
        for call, args in zip(invoke.call_args_list, [["task-list", "--run", RUN],
                                                      ["inbox", "--terminal", "run:" + RUN,
                                                       "--pending-questions"]]):
            self.assertEqual(call.args[0], [sys.executable, "orchestration", *args,
                                            "--environment", "local", "--json"])
            self.assertFalse(Path(call.kwargs["cwd"]).exists())
            self.assertGreater(call.kwargs["timeout"], 0)

    @patch.dict(os.environ, ORCA_CLI_COMMAND=sys.executable)
    @patch("orca_run.subprocess.run")
    def test_bad_scope_fails_before_reads_and_errors_are_redacted(self, invoke):
        for run, watch in [(RUN + " ", []), ("--all", []), (RUN, ["private"]), (RUN, [A, A])]:
            with self.assertRaises(ValueError):
                observe(run, watch)
        with patch.dict(os.environ, ORCA_CLI_COMMAND="orca"), self.assertRaises(ValueError):
            observe(RUN, [])
        invoke.assert_not_called()
        for output in ["private", '{"ok":false,"error":"private"}',
                       '{"ok":true,"result":{"tasks":[],"runId":"private"}}']:
            invoke.return_value = subprocess.CompletedProcess([], 0, output)
            with self.assertRaises(ValueError) as caught:
                observe(RUN, [])
            self.assertNotIn("private", str(caught.exception))
        invoke.side_effect = subprocess.TimeoutExpired("private", 20)
        with self.assertRaisesRegex(ValueError, "^Orca read failed"):
            observe(RUN, [])


if __name__ == "__main__":
    unittest.main()
