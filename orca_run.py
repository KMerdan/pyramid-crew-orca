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


def reduce_run(run: str, watch: list[str], tasks: dict, inbox: dict) -> dict:
    """Reduce the two CLI result objects. Never interpret an assignment as proof."""
    _scope(run, watch)
    if (not isinstance(tasks, dict) or tasks.get("runId") != run
            or not isinstance(inbox, dict) or inbox.get("runId", run) != run
            or not isinstance(tasks.get("tasks"), list) or not isinstance(inbox.get("messages"), list)):
        raise ValueError("Cannot confirm local Run responses.")

    def recover(targets=()):
        return _action("recover_run", targets, "Reconcile tasks, dispatches and liveness before any retry.")

    rows = {}
    for row in tasks["tasks"]:
        if not isinstance(row, dict) or not _id(row.get("id"), "task"):
            return recover()
        key = row["id"]
        if row.get("runId", run) != run:
            raise ValueError("Task belongs to a different Run.")
        if key in rows:
            return recover([key])
        rows[key] = row

    pending = set()
    for message in inbox["messages"]:
        if not isinstance(message, dict) or message.get("to") != "run:" + run:
            raise ValueError("Cannot confirm the Run mailbox.")
        payload = message.get("payload")
        if (message.get("type") != "question" or message.get("questionStatus") != "pending"
                or not isinstance(payload, dict) or not _id(payload.get("taskId"), "task")):
            return recover()
        key = payload["taskId"]
        current = rows.get(key, {})
        if (current.get("status") != "dispatched" or not _id(payload.get("dispatchId"), "ctx")
                or current.get("dispatchId") != payload["dispatchId"]):
            return recover([key])
        pending.add(key)
    if pending:
        return _action("reply", pending, "Check pending questions in the owning chat and reply in scope.")

    selected = set(watch or rows)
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
    if uncertain or tasks.get("nextCursor") or inbox.get("nextCursor"):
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
                          read("inbox", "--terminal", "run:" + run, "--pending-questions"))
