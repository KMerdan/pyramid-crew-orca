"""Project selected Core nodes and an optional approved briefing to stdout. No host calls."""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys

from core_profile import identity, rule_view
from core_reader import reader
from crew_check import _intake
from handoffs import check_nodes


LIMIT = 65536
PRIVATE = re.compile(
    r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]|(?:^|\s)(?:[/~]|[a-z]:\\)"
    r"|(?:GUARD-|CTX-|orca_session_id:|(?:run|task|ctx|msg)_[0-9a-f]{12}|https?://)", re.I)


def require(valid):
    if not valid:
        raise ValueError("Unconfirmed snapshot or summary.")


def unique(pairs):
    result = dict(pairs)
    require(len(result) == len(pairs))
    return result


def fields(row, keys):
    require(isinstance(row, dict) and row.keys() == set(keys.split()))


def label(value, length=200):
    require(isinstance(value, str) and 0 < len(value) <= length and value == value.strip()
            and not PRIVATE.search(value))


def approved(path, basis, nodes):
    """Allow only the coordinator's bounded, already-redacted description of this observation."""
    require(path.is_file() and not path.is_symlink() and path.stat().st_size <= LIMIT)
    with path.open("rb") as source:
        data = source.read(LIMIT + 1)
    require(len(data) <= LIMIT)
    row = json.loads(data.decode("utf-8"), object_pairs_hook=unique)
    fields(row, "basis as_of chat run goal criteria members approval handoff question conclusion scope")
    require(row["basis"] == basis)
    stamp = datetime.strptime(row["as_of"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    require(stamp.strftime("%Y-%m-%dT%H:%M:%SZ") == row["as_of"] and stamp <= datetime.now(timezone.utc))
    for key in ("chat", "run", "goal", "question", "conclusion"):
        if row[key] is not None:
            label(row[key])
    for key in ("criteria", "members", "scope"):
        require(isinstance(row[key], list) and len(row[key]) <= 16)
    for criterion in row["criteria"]:
        label(criterion)
    names = {"Orchestrator", "You"}
    for member in row["members"]:
        fields(member, "name role state node task dispatch")
        label(member["name"], 40)
        label(member["role"], 80)
        require(member["name"] not in names and member["node"] in nodes)
        names.add(member["name"])
        require(member["state"] in ("working", "waiting", "reported", "offline", "unknown"))
        if member["task"] is not None:
            require(row["run"] is not None)
            label(member["task"], 60)
        if member["dispatch"] is not None:
            require(member["task"] is not None)
            label(member["dispatch"], 60)
    if (decision := row["approval"]) is not None:
        fields(decision, "decision status source")
        require(decision["status"] in ("pending", "approved", "declined"))
        label(decision["decision"])
        label(decision["source"])
    if (handoff := row["handoff"]) is not None:
        fields(handoff, "from to action")
        require(handoff["from"] in names and handoff["to"] in names)
        label(handoff["action"])
    for item in row["scope"]:
        fields(item, "node label")
        require(item["node"] in nodes)
        label(item["label"])
    return row


def task(facts, context, node):
    packet = facts("inspect", "--node", node)
    status = facts("inspect", "--status", node)
    require(packet["schema"] == "agent-task-v1" and status["schema"] == "pyramid-node-status-v1"
            and packet["task"] == node == status["focus"]["target"]
            and packet["context"] == context == status["context"]
            and packet["verification"] == status["verification"] in ("unverified", "pending", "failed", "passed")
            and packet["execution"] == status["execution"] in
            ("planned", "working", "paused", "implemented", "needs-rework"))
    owner = packet["owner"]
    require(owner is None or isinstance(owner, str) and owner)
    gap = any(d["node"] == node and d["reason"] == "proof_gap" for d in status["diagnoses"])
    return {
        "id": node, "gate": packet["kind"] == "audit", "claimed": owner is not None,
        "execution": packet["execution"], "verification": packet["verification"],
        # A proof-only failure stays pending. A simultaneous product defect can fail the audit.
        "proof_gap": gap and status["verification"] in ("pending", "failed"),
    }


def workspace_digest(raw, project):
    """Match the original local checkout before hashing the ID visible to the isolated frame."""
    require(len(raw) <= LIMIT)
    envelope = json.loads(raw, object_pairs_hook=unique)
    require(envelope["ok"] is True)
    row = envelope["result"]["worktree"]
    identity = row["identity"]
    address = row["address"]
    require(row["hostId"] == identity["executionHostId"] == address["environment"] == "local")
    require(re.fullmatch(r"[^/:\s]+", row["repoId"]))
    require(row["path"] == str(project) and row["id"] == f'{row["repoId"]}::{project}')
    key = identity["key"]
    require(re.fullmatch(r"wt2:local:[A-Za-z0-9._-]{1,128}", key))
    require(address["worktree"] == "identity:" + key)
    return sha256(address["worktree"].encode()).hexdigest()


def project(args):
    nodes = check_nodes(args.node)
    require(1 <= len(nodes) <= 16 and all(len(node) <= 80 for node in nodes))
    require(re.fullmatch("[0-9a-f]{12,64}", args.candidate))
    prior = args.prior.expanduser().absolute()
    # Read the CLI envelope before taking a shared project lock.
    require(not sys.stdin.isatty())
    raw = sys.stdin.buffer.read(LIMIT + 1)
    with reader(args.project.expanduser(), args.runtime.expanduser(), prior) as binding:
        workspace = workspace_digest(raw, binding.project)
        facts, _, context, observed, rules = _intake(binding, prior, link_run=False)
        require(binding.head and observed and observed[1] in ("main", "linked", "separate")
                and rules["status"] == "observed")
        summary = facts("inspect", "--summary")
        require(summary["schema"] == "pyramid-summary-v1" and summary["context"] == context
                and summary["project"] == binding.manifest and summary["lifecycle"]["status"] in
                ("active", "completed", "archived") and type(summary["closure_ready"]) is bool)
        intent = check_nodes([summary["intent"]["id"]])[0]
        require(len(intent) <= 80 and intent == binding.plan["intent"]["id"])
        view = {
            "schema": "pyramid-crew-view-v1",
            "workspace": workspace,
            "location": observed[2], "candidate": args.candidate, "intent": intent,
            "graph_version": context["graph_version"], "plan_revision": context["plan_revision"],
            "lifecycle": summary["lifecycle"]["status"], "closure_ready": summary["closure_ready"],
            "tasks": [task(facts, context, node) for node in nodes],
        }
        # Bind notes to the exact head, worktree, candidate and selected nodes without
        # exporting a Core guard. An old document is never a continuation credential.
        view["basis"] = sha256(json.dumps([view, binding.head], sort_keys=True).encode()).hexdigest()
        view["summary"] = approved(args.summary, view["basis"], nodes) if args.summary else None
        require(identity(binding.query, binding.project, context, prior) == observed
                and rule_view(binding.query, context, binding.state) == rules)
        view["as_of"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    output = json.dumps(view, indent=2, ensure_ascii=False)
    require(len(output.encode("utf-8")) < LIMIT)
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, required=True, help="Original local Git worktree")
    parser.add_argument("--runtime", type=Path, required=True, help="Bound Core with identity and rules")
    parser.add_argument("--prior", type=Path, required=True, help="Owner's prior inspect --identity record")
    parser.add_argument("--worktree-stdin", action="store_true", required=True,
                        help="Read orca worktree show --json for this local project from stdin")
    parser.add_argument("--candidate", required=True, help="Coordinator-confirmed candidate digest (12–64 lowercase hex)")
    parser.add_argument("--node", action="append", required=True, help="Core node to show (repeat, up to 16)")
    parser.add_argument("--summary", type=Path, help="Approved redacted JSON matched to this basis")
    try:
        print(project(parser.parse_args()))
    except (OSError, RuntimeError, ValueError, KeyError, TypeError, AttributeError, IndexError, subprocess.SubprocessError):
        parser.exit(1, "Crew view withheld. Recheck the original worktree, prior identity, nodes, candidate "
                       "and approved summary against the current Core head.\n")


if __name__ == "__main__":
    main()
