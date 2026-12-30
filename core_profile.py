"""Cross-check Core's advisory projections against one validated, locked V3 head."""

from __future__ import annotations

import hashlib

from handoffs import check_nodes, step


def native(path):
    info = path.stat()
    return f"{info.st_dev}:{info.st_ino}"


def live_identity(query):
    record = query("inspect", "--identity")
    if (record.get("schema") != "pyramid-identity-observation-v1"
            or record.get("authority") != "reference_only"
            or record.get("status") != "verified" or record.get("role") != "live"
            or not isinstance(record.get("guard"), str) or not record["guard"]):
        raise ValueError("Unverified or archived location. Reconcile the authoritative worktree first.")
    return record


def identity(query, project, context, prior):
    record = live_identity(query)
    ids = record["identities"]
    checkout = ids["checkout"]
    revision = record["revision"]
    if checkout["registered"] is not True:
        raise ValueError("Unverified Git worktree registration. Reconcile the original location.")
    if (record["path"] != str(project) or record["root"] != native(project)
            or ids["project"]["metadata"] != native(project / ".pyramid")
            or checkout["kind"] not in ("main", "linked", "separate", "directory")
            or ids["intent"]["plan_id"] != context["plan_id"]
            or revision["context_id"] != context["id"]
            or any(revision[k] != context[k] for k in ("plan_revision", "graph_version"))):
        raise ValueError("Identity does not match the worktree or current intent.")
    if prior:
        decision = query("inspect", "--identity", "--prior", str(prior))
        target = decision["target"]
        if (decision["schema"] != "pyramid-identity-decision-v1"
                or decision["authority"] != "reference_only" or target["status"] != "verified"
                or target["path"] != str(project) or target["guard"] != record["guard"]
                or decision["relation"] != "continuous" or decision["successor"] != str(project)
                or decision["levels"]["intent"]["relation"] != "continuous"
                or "claims" in decision["invalidated"] or decision["review"]):
            raise ValueError("Different or uncertain worktree, intent or claims. Reconcile before handoff.")
    # Distinguish local views of identical plans. A display label cannot prove continuity.
    label = "|".join((checkout["id"], ids["project"]["id"], ids["intent"]["id"]))
    history = "observed" if revision.get("ledger") else "unknown"
    if "history-missing" in record["reasons"]:
        history = "history-missing"
    return record["guard"], checkout["kind"], hashlib.sha256(label.encode()).hexdigest()[:16], history


def rule_view(query, context, state):
    reply = query("inspect", "--rules")
    rows = reply["rules"]
    if (reply["schema"] != "pyramid-rule-view-v1" or reply["context"] != context
            or not all(isinstance(reply[k], list) for k in ("rules", "conflicts", "unrecorded"))):
        raise ValueError("Cannot verify the current rules.")
    records = state.get("rules", {}).get("records", {})
    if set(check_nodes([r["id"] for r in rows])) != set(records):
        raise ValueError("Incomplete project rules. Verify the bound runtime.")
    active = mandatory = 0
    for row in rows:
        latest = records[row["id"]][-1]
        if (any(row.get(k) != value for k, value in latest.items())
                or type(row["in_force"]) is not bool
                or row["authority"] not in ("mandatory", "established", "observed")):
            raise ValueError("Inconsistent rule authority or revision.")
        if row["in_force"]:
            active += 1
            mandatory += row["authority"] == "mandatory"
            if row["source_status"] != "same" or row["unresolved"]:
                raise ValueError("Active rule source changed or unconfirmed. Verify with the owner.")
    if reply["unrecorded"] or any(not c["controlling"] for c in reply["conflicts"]):
        raise ValueError("Resolve outstanding rule proposals or conflicts with the owner.")
    return {"status": "observed", "active": active, "mandatory": mandatory,
            "conflicts": len(reply["conflicts"])}


def routing(query, context, plan, report):
    """Display only Core-selected roles. Never resolve a role or expose a model ID."""
    policy = plan.get("model_policy")
    if policy is None:
        return {"status": "unrouted", "roles": {}}
    host = policy["host"]
    if host not in ("codex", "claude"):
        raise ValueError("Unrecognized route host.")
    roles = {}
    handoff = report["handoff"]
    targets = report["first_group"] or handoff["targets"][:1]
    for node in targets:
        if node.startswith("task_"):  # An Orca Task has no inferred Core mapping.
            continue
        packet = query("inspect", "--node", node)
        if (packet["schema"] != "agent-task-v1" or packet["context"] != context or packet["task"] != node):
            raise ValueError("Cannot bind the route to this node.")
        for name in ("model_route", "audit_model_route"):
            route = packet[name]
            role = route["role"]
            if (role not in ("plan", "execute", "check", "advise") or route["host"] != host
                    or name == "audit_model_route" and role != "check"
                    or route["model"] != policy["roles"][role]
                    or host == "claude" and route["resolved"] != policy["resolved"][role]):
                raise ValueError("Inconsistent model route. Check the current Core policy.")
        roles[node] = packet["model_route"]["role"]
    return {"status": "routed", "host": host, "roles": roles}


def _reason(message):
    # Retain Core categories, never emit user-supplied paths or finding text.
    for prefix, category in (("Baseline is ", "baseline-not-current"),
                             ("No impact records cover ", "missing-impact-coverage"),
                             ("Scope drift ", "unresolved-scope-drift"),
                             ("Assurance is stale", "stale-assurance"),
                             ("Required inspection ", "inspection"),
                             ("Material finding ", "open-finding")):
        if message.startswith(prefix):
            return category
    if message.endswith(" is not verified"):
        return "unverified-prerequisite"
    return "other-core-blocker"


def _readiness(query, context, node):
    result = query("inspect", "--audit-readiness", node, "--full")
    if (result["context"] != context or result["schema"] != "pyramid-audit-readiness-v1"
            or result["target"] != node or type(result["ready"]) is not bool
            or not isinstance(result["blockers"], list) or result["ready"] and result["blockers"]):
        raise ValueError("Cannot verify Core audit readiness.")
    return {"ready": result["ready"], "blockers": len(result["blockers"]),
            "reasons": sorted(_reason(message) for message in result["blockers"])}


def enrich(query, report, binding, advertised, slots):
    manifest, plan, state = binding.manifest, binding.plan, binding.state
    context = query("validate")["context"]
    status = query("inspect", "--status", "--max-agents", str(slots))
    summary = query("inspect", "--summary")
    if (summary["project"] != manifest
            or status["intent"] != summary["intent"]["id"] or status["intent"] != plan["intent"]["id"]
            or manifest["plan_id"] != context["plan_id"] or plan["plan_id"] != context["plan_id"]
            or context["plan_revision"] != plan["revision"] or context["graph_version"] != state["graph_version"]
            or report["candidates"] != len(summary["ready"]) and report["lifecycle"] == "active"):
        raise ValueError("Inconsistent plan, intent or ready set. Discard the preview.")
    frontier = query("inspect", "--parallel-ready", "--max-agents", str(slots))
    if report["lifecycle"] == "active":
        first = frontier["groups"][0] if frontier["groups"] else None
        suggested = status["suggested_batch"]
        if bool(first) != bool(suggested) or first and any(
                first[k] != suggested[k] for k in ("task_ids", "recommended_subagents", "isolation", "join_gate")):
            raise ValueError("Core status and first parallel group disagree.")
    codes = {"broad-write-scope", "open-scope-drift", "missing-write-scope-for-writing-effect",
             "missing-impact-coverage", "dependency-coupling", "write-scope-overlap",
             "agent-budget-below-two", "shared-assets-without-batch-refresh", "no-parallel-safe-peer-in-wave"}
    report["serial_reasons"] = sorted({reason.split(":", 1)[0] for item in frontier["serial_tasks"]
                                       if item["task"] in report["handoff"]["targets"]
                                       for reason in item["reasons"]} & codes)
    pending = summary["pending_audits"]
    # Core's implemented count includes implemented audit nodes. Keep those
    # exclusively in the gate list. Do not treat a locked gate as ready.
    implemented = check_nodes(sorted(n for n, row in state["nodes"].items()
                                     if row["execution"] == "implemented" and row["verification"] != "passed"))
    if len(implemented) != report["unaudited_implementations"]:
        raise ValueError("Cannot identify all outstanding implementations. Reconcile with Core.")
    gates = query("inspect", "--pending-audits")
    rows = gates["nodes"]
    if (gates["schema"] != "pyramid-query-v1" or gates["context"] != context
            or gates["query"] != "pending-audits" or not isinstance(rows, list)
            or set(check_nodes([row["id"] for row in rows])) != set(pending)
            or any(row["kind"] != "audit" or row["verification"] == "passed" for row in rows)):
        raise ValueError("Inconsistent pending gates. Check the bound runtime.")
    report.update(
        intent=check_nodes([status["intent"]])[0], plan_revision=context["plan_revision"],
        graph_version=context["graph_version"],
        next_outcome=check_nodes([status["outcome"]])[0] if status["outcome"] is not None else None,
        audit_readiness={node: _readiness(query, context, node) for node in implemented},
        awaiting_verification=[node for node in implemented if node not in pending],
        pending_gates=[{"node": row["id"], "implemented": row["id"] in implemented,
                        "blocked_by": check_nodes(row["blocked_by"])} for row in rows],
        blocked=check_nodes(summary["blocked"]),
    )
    report["routing"] = routing(query, context, plan, report)
    reason = None
    if report["handoff"]["action"] in ("review", "joint_review"):
        for node in report["handoff"]["targets"]:
            audit = report["audit_readiness"]
            if node not in audit:
                audit[node] = _readiness(query, context, node)
            if not audit[node]["ready"]:
                reason = "Resolve current Core audit blockers before proposing review."
    if not advertised["inspect --rules"] and binding.version == "5.4.0":
        reason = "Rules unavailable. Verify applicable instructions with the bound Core and owner."
    elif report["routing"]["status"] == "routed" and report["handoff"]["action"] in {
            "parallel", "serial", "assign_existing", "repair", "run_join", "joint_review", "review", "collect_proof"}:
        reason = "Verify the Core route, existing Check receipts and authorization before any handoff."
    if reason:
        report.update(worker_ceiling=0, advice=reason, handoff=step("resolve_hold", reason))
