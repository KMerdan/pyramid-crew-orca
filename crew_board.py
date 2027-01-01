"""Print the Pyramid facts the sidebar needs, through the write-blocking reader only.

One JSON object, always. Problems are fixed codes: Core's messages and tracebacks
can hold paths, so they never leave this process.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import sys

# Pyramid Task's NODE_ROLE. Kinds outside EXECUTABLE are never claimed.
STAGE = {
    "intent": "plan", "outcome": "plan", "capability": "plan",
    "work-package": "plan", "decision": "plan", "contract": "plan",
    "implementation": "execute", "integration": "execute", "risk-control": "execute",
    "audit": "check", "research": "advise",
}
EXECUTABLE = {"research", "contract", "implementation", "integration", "risk-control", "audit"}
ROLES = ("plan", "execute", "check", "advise")
# Core's AUDIT_BLOCKING: what a gate covers, directly or through others.
COVERS = {"requires", "contract-requires", "validation-requires", "integration-requires"}
# Core writes these only together with a plan.
HISTORY = ("history", "archives", "events", "head.json", "state.json", "graph.json")

# The reader explains each stop in words. tests/test_crew_board.py fails when one of these changes there.
REASONS = {
    "Cannot guarantee a shared project lock": "core-unsupported",
    "Unknown project runtime or format.": "core-unsupported",
    "Unsupported runtime or downgrade.": "core-unsupported",
    "Runtime mismatch.": "core-unsupported",
    "Select a trusted runtime outside the project.": "core-missing",
    "Incomplete runtime pin.": "core-missing",
    "Select the project's trusted plugin": "core-missing",
    # A writer holds the project. Like a change, it is gone on the next read.
    "Core is busy": "core-changed",
    "Project moved.": "core-changed",
    "Project changed while": "core-changed",
    "Project or runtime changed.": "core-changed",
}


def unreadable(problem):
    return {"state": "unreadable", "problem": problem}


def models(plan):
    """The owner's recorded choice, or None. Never a default."""
    policy = plan.get("model_policy")
    if not isinstance(policy, dict) or policy.get("host") not in ("codex", "claude"):
        return None
    roles = policy.get("roles")
    if not isinstance(roles, dict) or any(not isinstance(roles.get(r), str) or not roles[r].strip() for r in ROLES):
        return None
    return {"host": policy["host"], "roles": {r: roles[r] for r in ROLES}}


def gates(plan):
    """Every joint gate with the nodes it covers, in the order in which Core prefers one."""
    below = {}
    for edge in plan["edges"]:
        if edge["type"] in COVERS:
            below.setdefault(edge["from"], []).append(edge["to"])
    found = []
    for node in sorted(plan["nodes"], key=lambda n: (n["wave"], n["level"], n["id"])):
        if node["kind"] != "audit" or node["selection"] != "primary":
            continue
        covered, queue = set(), list(below.get(node["id"], []))
        while queue:
            current = queue.pop()
            if current not in covered:
                covered.add(current)
                queue.extend(below.get(current, []))
        found.append({"id": node["id"], "covers": sorted(covered)})
    return found


def facts(binding, slots):
    plan, state = binding.plan, binding.state
    valid = binding.query("validate")
    if valid["valid"] is not True:
        raise ValueError("Core cannot validate this plan.")
    context = valid["context"]
    budget = ("--max-agents", str(slots))
    with ThreadPoolExecutor() as pool:
        summary, status, frontier, blocked = pool.map(lambda args: binding.query("inspect", *args), (
            ("--summary",), ("--status", *budget), ("--parallel-ready", *budget), ("--blocked",)))
    if any(reply["context"] != context for reply in (summary, status, frontier, blocked)):
        raise ValueError("Project or runtime changed.")

    lifecycle = status["lifecycle"]
    active = lifecycle == "active"
    live = {node: name for name in ("ready", "working", "paused", "blocked") for node in summary[name]}
    locked = {n["id"] for n in blocked["nodes"] if n["availability"] == "locked"}
    tasks, held = [], []
    for node in sorted(plan["nodes"], key=lambda n: (n["wave"], n["level"], n["id"])):
        record = state["nodes"][node["id"]]
        if node["selection"] != "primary" or node["kind"] not in EXECUTABLE or record["execution"] == "superseded":
            continue
        # Core's live answer decides. The stored state only names what Core does not list.
        value = live.get(node["id"])
        if value == "blocked" and node["id"] in locked:
            value = "locked"  # Core's short list does not tell waiting for others from a real obstacle.
        elif value == "ready" and record["execution"] == "needs-rework":
            value = "needs-rework"
        elif value is None:
            value = {"passed": "verified"}.get(record["verification"]) or (
                "awaiting-check" if record["execution"] == "implemented" else None)
            if value == "awaiting-check" and record.get("blocker") and not any(
                    check["result"] == "failed" for check in (record.get("last_audit") or {}).get("checks") or []):
                # A hold from elsewhere, such as a gate after its outcome failed. The intake stops there too.
                # After its own failed check, the intake decides from the recorded cause.
                value = "blocked"
                held.append(node["id"])
        if value is None:
            raise ValueError("Core lists no state for a task.")
        tasks.append({
            "id": node["id"], "title": node["title"], "kind": node["kind"], "stage": STAGE[node["kind"]],
            "state": value, "gate": node["kind"] == "audit",
            "claimed": record["execution"] in ("working", "paused") and bool(record.get("owner")),
        })

    checkable = [{k: t[k] for k in ("id", "title", "kind")} for t in tasks if t["state"] == "awaiting-check" or t["gate"] and t["state"] in ("ready", "needs-rework")]
    focus = status["focus"] or {}
    if focus.get("ready") is True and all(t["id"] != focus["target"] for t in tasks):
        # An outcome or the intent itself can be ready for its check.
        checkable += [{k: n[k] for k in ("id", "title", "kind")} for n in plan["nodes"] if n["id"] == focus["target"]]
    return {
        "root": str(binding.project), "runtime": str(binding.fingerprint[0]),
        "context": {"id": context["id"], "planId": context["plan_id"],
                    "planRevision": context["plan_revision"], "graphVersion": context["graph_version"]},
        "lifecycle": lifecycle, "title": plan["title"], "goal": plan["intent"].get("statement"),
        "progress": {k: status["progress"][k] for k in ("implemented", "executable", "verified", "primary")},
        "tasks": tasks,
        "groups": [{"ids": g["task_ids"], "joinGate": g["join_gate"], "isolation": g["isolation"]}
                   for g in frontier["groups"]] if active else [],
        "serial": [t["task"] for t in frontier["serial_tasks"]] if active else [],
        "pendingAudits": summary["pending_audits"],
        "closureReady": status["closure_ready"],
        "models": models(plan),
        "blockers": [n["id"] for n in blocked["nodes"] if n["availability"] == "blocked"] + held if active else [],
        "onHold": held if active else [],
        "checkable": checkable if active else [],
        # For the end of a team: a launch can name an outcome, which is no task.
        "verified": [n["id"] for n in plan["nodes"] if state["nodes"][n["id"]]["verification"] == "passed"],
        "gates": gates(plan),
    }


def read(project, runtime, slots):
    from core_reader import reader

    meta = project / ".pyramid"
    if not meta.exists() and not meta.is_symlink():
        return {"state": "none"}
    if not (meta / "project.json").exists():
        if (meta / "plan.json").exists():
            return unreadable("core-unsupported")  # Plans before V3 had no project record.
        return unreadable("core-unreadable") if any((meta / name).exists() for name in HISTORY) else {"state": "none"}
    if not runtime.is_dir():
        return unreadable("core-missing")
    try:
        with reader(project, runtime) as binding:
            result = {"state": "ready", "facts": facts(binding, slots)}
        return result  # After the reader confirmed that nothing moved.
    except ValueError as error:
        return unreadable(next((code for text, code in REASONS.items() if str(error).startswith(text)), "core-unreadable"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, type=Path)
    parser.add_argument("--runtime", required=True, type=Path)
    parser.add_argument("--slots", required=True, type=int)
    args = parser.parse_args()
    if sys.version_info < (3, 10):
        reading = unreadable("python-missing")
    else:
        try:
            reading = read(args.project, args.runtime, args.slots)
        except Exception:  # Any surprise is one code. Its text could name files or guards.
            reading = unreadable("core-unreadable")
    print(json.dumps(reading))


if __name__ == "__main__":
    main()
