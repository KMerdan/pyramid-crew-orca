"""Choose a bounded next assignment from current Core facts. No writes or worker starts."""

from __future__ import annotations

import re


def check_nodes(ids):
    if (not isinstance(ids, list) or
            any(not isinstance(n, str) or not re.fullmatch(r"[A-Z][A-Z0-9-]*", n) for n in ids)
            or len(ids) != len(set(ids))):
        raise ValueError("Expected distinct Pyramid node IDs.")
    return ids


def step(action, reason, targets=(), owner="coordinator"):
    return dict(action=action, owner=owner, targets=list(targets), reason=reason)


def _node(read, node):
    row = read("--status", "pyramid-node-status-v1", node)
    focus = row["focus"]
    if (focus["target"] != node or type(focus["ready"]) is not bool
            or row["verification"] not in ("unverified", "pending", "failed", "passed")
            or row["execution"] not in ("planned", "working", "paused", "implemented", "needs-rework")
            or not isinstance(row["omitted"], dict)
            or not all(isinstance(items, list) for items in (row["diagnoses"], row["evidence"],
                           row["holds"], row["setup_blockers"], focus["refresh_inspection_ids"],
                           focus["blockers"]))):
        raise ValueError("Cannot confirm the requested node and its current readiness.")
    return row


def _proof_step(node, row, *, legacy, joint=False):
    """Only called after integration. Readiness never certifies a candidate."""
    target = [node]
    reasons = {d["reason"] for d in row["diagnoses"]}
    evidence = {e["action"] for e in row["evidence"]}
    focus = row["focus"]
    if row["omitted"]:
        return step("inspect_detail", "Resolve omitted findings from the full node view.", target)
    if "external_prerequisite" in reasons or (row["holds"] and not reasons):
        return step("resolve_hold", "Identify the missing prerequisite and its owner. Preserve work.", target)
    if reasons & {"planning_defect", "axiom_conflict", "proposition_defect"}:
        return step("reconsider_plan", "Reproduce the contract conflict before replanning.", target)
    if reasons - {"implementation_defect", "proof_gap", "interruption"}:
        return step("inspect_detail", "Classify the unresolved observation before acting.", target)
    # A reimplemented gate keeps its previous failed check until the next audit.
    # Require the reviewer to settle it on the new candidate instead of ordering another repair.
    if joint and "implementation_defect" in reasons and (row["verification"] != "pending" or row["holds"]):
        return step("inspect_detail", "Locate the affected component before requesting repair.", target)
    # Legacy plans lack machine-bound proofs. An independent reviewer still needs
    # actual evidence, but missing bindings alone are expected on those plans.
    if row["setup_blockers"] or "blocked" in evidence or ("unknown" in evidence and not legacy):
        return step("resolve_hold", "Resolve setup or evidence bindings for this candidate.", target)
    if focus["refresh_inspection_ids"]:
        return step("refresh_inspections", "Refresh required inspections at the saved batch boundary.", target)
    if evidence - {"collect", "refresh", "reuse", "unknown"}:
        return step("inspect_detail", "Verify the current proof contract before collecting evidence.", target)
    if evidence & {"collect", "refresh"} or (reasons & {"proof_gap", "interruption"} and evidence != {"reuse"}):
        return step("collect_proof", "Keep implementation. Re-audit available evidence or fill only the missing facts.",
                    target, "verifier")
    if not focus["ready"] or focus["blockers"]:
        return step("resolve_dependencies", "Inspect prerequisites and advance only the required inputs.", target)
    if joint:
        return step("joint_review", "Exercise the combined journey and resolve prior failures in the new audit.",
                    target, "independent_reviewer")
    return step("review", "Reconcile existing Check receipts first. Independently review the integrated result.",
                target, "independent_reviewer")


def batch_step(read, batch, join, unreviewed, ready, *, legacy, pending_gates):
    """Complete the saved group before consulting a replacement frontier."""
    check_nodes([*batch, *([join] if join is not None else [])])
    if join is not None and not batch:
        raise ValueError("A saved join needs the original batch members.")
    nodes = [(node, _node(read, node)) for node in batch]
    unfinished = [(node, row) for node, row in nodes if row["verification"] != "passed"]
    # Check execution before diagnoses. A prior defect can remain visible after a repair.
    for node, row in unfinished:
        # A repairable failure itself appears in holds. Use Core eligibility.
        if row["execution"] == "needs-rework" and node in ready:
            return step("repair", "Reproduce and repair this authorized scope. Keep unrelated proof.",
                        [node], "author")
    pending = [n for n, row in unfinished if row["execution"] != "implemented"]
    if pending:
        return step("reconcile_batch", "Recover incomplete members and confirm integration before review.", pending)
    gate = None
    if join and not unfinished:
        gate = _node(read, join)
        coverage = read("--audit-readiness", "pyramid-audit-readiness-v1", join, "--full")
        covered = check_nodes(coverage["covered_task_ids"])
        if coverage["target"] != join or not set(batch).issubset(covered):
            raise ValueError("Confirm the original group and its saved join before proceeding.")
        if gate["verification"] == "passed":
            record = read("--node", "agent-task-v1", join)
            if record["task"] != join or record["kind"] != "audit" or join in pending_gates:
                raise ValueError("The saved join is not a completed Core gate.")
        elif join not in pending_gates:
            raise ValueError("The saved join no longer matches a pending Core gate.")
    open_gate = gate and gate["execution"] == "implemented" and gate["verification"] != "passed"
    if unreviewed > len(unfinished) + int(bool(open_gate)):
        return step("recover_batch", "Match the remaining unaudited implementation to its saved batch and join.")
    if unfinished:
        # A blocked sibling must not hide a review that can unblock the join.
        steps = [_proof_step(n, row, legacy=legacy) for n, row in unfinished]
        return next((s for s in steps if s["action"] in ("review", "collect_proof")), steps[0])
    if gate is None or gate["verification"] == "passed":
        return None
    if gate["execution"] == "implemented":
        return _proof_step(join, gate, legacy=legacy, joint=True)
    # Audit nodes in Core are executable. Establish the joint observation
    # first, then have it independently reviewed like any other result.
    if join in ready:
        return step("run_join", "Exercise the saved joint scenario before its independent audit.",
                    [join], "verifier")
    eligible = [node for node in ready if node in covered]
    if eligible:
        return step("advance_prerequisite", "Keep this join open. Inspect eligible inputs in Core order.",
                    eligible)
    return step("resolve_dependencies", "Identify the unmet prerequisite and retain the saved join.", [join])
