"""Read one local Orca Run without consuming mail. No dispatch or state changes."""

from __future__ import annotations

import json
import os
from pathlib import Path
import re
import subprocess
import tempfile


def _id(value, kind):
    return isinstance(value, str) and re.fullmatch(kind + r"_[0-9a-f]{12}", value) is not None


def _scope(run, watch):
    if (not _id(run, "run") or not isinstance(watch, list)
            or any(not _id(item, "task") for item in watch) or len(set(watch)) != len(watch)):
        raise ValueError("Use one local Orca Run and distinct task IDs.")


def _action(action, targets, reason):
    return {"action": action, "owner": "coordinator", "targets": sorted(targets), "reason": reason}


def _partial(data):
    return any(data.get(key) for key in ("nextCursor", "hasMore", "truncated", "error"))


def _uncertain(run, data):
    """Compact CLI rows can omit Run IDs. Never ignore an explicit contradiction."""
    return _partial(data) or data.get("runId", run) != run or data.get("run_id", run) != run


def _payload(message):
    # The full native inbox encodes payload as JSON text. Some summaries decode it.
    data = message.get("payload")
    if isinstance(data, str):
        try:
            data = json.loads(data)
        except (ValueError, RecursionError):
            return None
    return data if isinstance(data, dict) else None


def completion_step(run, task, dispatch, message, *, latest, candidate, observed, handled):
    """Match a worker_done from the owning chat to one saved assignment, without consuming it.

    Supply dispatch-show's result.dispatch and the actual candidate and evidence SHA-256s.
    Record the message ID only after reconciling effects. Never trust an outcome flag alone.
    """
    _scope(run, [task])
    recover = _action("recover_run", [task], "Reconcile this receipt and any prior effects in the owning chat.")
    if not isinstance(message, dict) or message.get("type") != "worker_done":
        return recover
    payload = _payload(message)
    key = message.get("id")
    if (not _id(key, "msg") or key in handled
            or _uncertain(run, message) or message.get("to", "run:" + run) != "run:" + run
            or message.get("run_id") != run
            or not payload or _uncertain(run, payload) or payload.get("taskId") != task or payload.get("dispatchId") != dispatch
            or not _id(dispatch, "ctx") or not isinstance(latest, dict)
            or _uncertain(run, latest) or latest.get("run_id") != run or latest.get("task_id") != task
            or latest.get("id") != dispatch or latest.get("status") != "completed"
            or payload.get("outcome") != "succeeded"
            or not isinstance(candidate, str) or not re.fullmatch(r"[0-9a-f]{64}", candidate)
            or observed != candidate):
        return recover
    return _action("inspect_result", [task], "Check the actual test exits and evidence. A report alone cannot pass.")


def reduce_run(run: str, watch: list[str], tasks: dict, inbox: dict, *, dispatch_lookup=None) -> dict:
    """Reduce the two CLI result objects. Never interpret an assignment as proof."""
    _scope(run, watch)
    if (not isinstance(tasks, dict) or tasks.get("runId") != run
            or not isinstance(inbox, dict) or inbox.get("runId", run) != run
            or not isinstance(tasks.get("tasks"), list) or not isinstance(inbox.get("messages"), list)):
        raise ValueError("Cannot confirm local Run responses.")

    def recover(targets=()):
        return _action("recover_run", targets, "Reconcile tasks, dispatches and liveness before any retry.")

    if _uncertain(run, tasks) or _uncertain(run, inbox):
        return recover()
    rows = {}
    for row in tasks["tasks"]:
        if not isinstance(row, dict) or not _id(row.get("id"), "task"):
            return recover()
        key = row["id"]
        if row.get("runId", run) != run:
            raise ValueError("Task belongs to a different Run.")
        if _uncertain(run, row) or key in rows:
            return recover([key])
        rows[key] = row

    selected = set(watch or rows)
    pending = {}
    for message in inbox["messages"]:
        if not isinstance(message, dict) or message.get("to") != "run:" + run:
            raise ValueError("Cannot confirm the Run mailbox.")
        payload = _payload(message)
        if (_uncertain(run, message) or message.get("type") != "question" or message.get("questionStatus") != "pending"
                or not payload or _uncertain(run, payload) or not _id(payload.get("taskId"), "task")):
            return recover()
        key = payload["taskId"]
        current = rows.get(key, {})
        if (key not in selected or current.get("status") != "dispatched"
                or not _id(payload.get("dispatchId"), "ctx")):
            return recover([key])
        # Compact task-list rows may omit dispatchId. Verify against the latest
        # Dispatch before proposing a reply, never against the question alone.
        dispatch = current.get("dispatchId")
        if dispatch_lookup is not None and key not in pending:
            reply = dispatch_lookup(key)
            latest = reply.get("dispatch") if isinstance(reply, dict) else None
            if (not isinstance(latest, dict) or _uncertain(run, reply) or _uncertain(run, latest)
                    or latest.get("task_id") != key or latest.get("run_id") != run
                    or latest.get("status") not in ("dispatched", "running")
                    or dispatch is not None and dispatch != latest.get("id")):
                return recover([key])
            dispatch = latest.get("id")
        if key in pending:
            dispatch = pending[key]
        if dispatch != payload["dispatchId"]:
            return recover([key])
        pending[key] = dispatch
    if pending:
        return _action("reply", pending, "Check pending questions in the owning chat and reply in scope.")

    # Settled work from an earlier batch can remain in a long-lived Run.
    uncertain = selected.difference(rows)
    other_failures = False
    groups = {"completed": [], "ready": [], "dispatched": []}
    for key, row in rows.items():
        status = row.get("status")
        if key not in selected and status == "completed":
            continue
        if key not in selected and status == "failed":
            other_failures = True
            continue
        if (key not in selected or not isinstance(status, str) or status not in groups
                or (status == "dispatched" and not _id(row.get("dispatchId"), "ctx"))
                or (status == "ready" and (row.get("dispatchId") or row.get("assignee")))):
            uncertain.add(key)
        else:
            groups[status].append(key)
    if uncertain:
        return recover(uncertain)
    if groups["completed"]:
        reason = "Read reports and verify evidence against the current candidate before advancing."
        if other_failures:
            reason += " Reconcile earlier failures separately. Do not retry cancelled work."
        return _action("inspect_result", groups["completed"], reason)
    if other_failures:
        return recover()
    if groups["ready"]:
        return _action("assign_existing", groups["ready"],
                       "Recheck prerequisites, Core guards and capacity before assigning existing tasks.")
    if groups["dispatched"]:
        return _action("wait_for_worker", groups["dispatched"],
                       "Continue retained work and let Orca wake the coordinator.")
    return {}


def observe(run: str, watch: list[str]) -> dict:
    """Pin reads to this machine. Never use check, which can consume the coordinator's mail."""
    _scope(run, watch)
    cli = Path(os.environ.get("ORCA_CLI_COMMAND", ""))
    if not cli.is_absolute() or not cli.is_file() or not os.access(cli, os.X_OK):
        raise ValueError("Select the trusted absolute Orca CLI executable in ORCA_CLI_COMMAND.")
    with tempfile.TemporaryDirectory(prefix="crew-run-") as work:
        def read(*args):
            try:
                result = subprocess.run(
                    [str(cli), "orchestration", *args, "--environment", "local", "--json"],
                    cwd=work, check=True, timeout=20, stdin=subprocess.DEVNULL,
                    capture_output=True, encoding="utf-8",
                )
                reply = json.loads(result.stdout)
                if isinstance(reply, dict) and reply.get("ok") is True:
                    return reply.get("result")
            except (OSError, ValueError, subprocess.SubprocessError):
                pass
            raise ValueError("Orca read failed. Verify the local Run in its coordinating chat.")

        return reduce_run(run, watch, read("task-list", "--run", run),
                          read("inbox", "--terminal", "run:" + run, "--pending-questions"),
                          dispatch_lookup=lambda key: read("dispatch-show", "--task", key))
