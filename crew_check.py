"""Find the next Crew handoff from live Pyramid and optional local Orca observations."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
from functools import cache

from core_reader import reader
from core_profile import enrich, identity, rule_view
from handoffs import batch_step, check_nodes, step
from orca_run import observe


def capabilities(run):
    """Only advertise options the selected CLI lists. Never execute optional operations."""
    root = run("--help")
    inspect = run("inspect", "--help")

    def has(text, word):
        return re.search(r"(?<![\w-])" + re.escape(word) + r"(?![\w-])", text) is not None

    models = run("models", "--help") if has(root, "models") else ""
    return {
        **{"inspect " + flag: has(inspect, flag) for flag in
           ("--identity", "--prior", "--rules", "--snapshot", "--status", "--summary", "--audit-readiness",
            "--continuation", "--parallel-ready", "--pending-audits", "--ready", "--node")},
        "models run --coverage-gate": has(models, "run") and has(run("models", "run", "--help"), "--coverage-gate"),
        "coverage --collect": has(root, "coverage") and has(run("coverage", "--help"), "--collect"),
        **{"models " + cmd: has(models, cmd) for cmd in ("reselect", "activity", "pending-checks")},
    }


def preview(query, slots, isolated_writers, *, batch=(), join=None, run_step=None):
    """Summarize Core's first group without scheduling any work or returning guards."""
    valid = query("validate")
    context = valid["context"]
    if (valid["valid"] is not True or valid["project_format_version"] != 3
            or not all(context.get(key) is not None for key in
                       ("id", "plan_id", "plan_revision", "graph_version"))):
        raise ValueError("Cannot confirm a valid V3 plan and context.")

    def read(flag, schema, *args):
        reply = query("inspect", flag, *args)
        if reply["context"] != context or reply["schema"] != schema:
            raise ValueError("Core context or response format changed. Repeat the read before acting.")
        return reply

    budget = ("--max-agents", str(slots))
    status = read("--status", "pyramid-status-v1", *budget)
    continuation = read("--continuation", "pyramid-continuation-v1")
    summary = read("--summary", "pyramid-summary-v1")
    pending = check_nodes(summary["pending_audits"])
    ready = check_nodes(summary["ready"])
    unreviewed = summary["summary"]["availability"].get("implemented", 0)
    frontier = read("--parallel-ready", "pyramid-parallel-frontier-v1", *budget)
    groups = frontier["groups"]
    count = frontier["candidate_count"]
    lifecycle = status["lifecycle"]
    if (frontier["max_agents"] != slots or summary["lifecycle"]["status"] != lifecycle
            or type(unreviewed) is not int or unreviewed < 0
            or type(status["closure_ready"]) is not bool or summary["closure_ready"] is not status["closure_ready"]
            or lifecycle not in ("active", "completed", "archived")
            or type(count) is not int or count < 0
            or not all(isinstance(items, list) for items in
                       (groups, continuation["nodes"], status["working"], status["paused"]))):
        raise ValueError("Unsupported Core response. Check the selected runtime.")

    report = {
        "lifecycle": lifecycle, "slots_including_coordinator": slots,
        "isolated_writers": isolated_writers, "candidates": count,
        "continuations": len(continuation["nodes"]),
        "pending_audits_including_locked": len(pending),
        "unaudited_implementations": unreviewed,
        "first_group": [], "worker_ceiling": 0,
    }

    def result(handoff):
        return {**report, "handoff": handoff, "advice": handoff["reason"]}

    if lifecycle != "active":
        return result(step("inactive", "Respect the inactive intent. Review lifecycle before any successor."))
    # Give incoming questions and results priority over new work. A ready
    # Orca Task cannot displace an outstanding Core review.
    if run_step and run_step["action"] != "assign_existing":
        return result(run_step)
    if continuation["nodes"] or status["working"] or status["paused"]:
        return result(step("reconcile_batch", "Match claims, live dispatches and late results before reassignment."))
    prior = batch_step(read, batch, join, unreviewed, ready,
                       legacy=status.get("verification_mode") == "legacy-unbound", pending_gates=pending)
    if prior:
        return result(prior)
    if status["closure_ready"]:
        return result(step("confirm_scope", "Confirm evidence and scope before an authorized close."))
    focus = status["focus"] or {}
    if focus.get("ready") is True:
        return result(step("joint_review", "Check current evidence at the focused acceptance boundary.",
                           check_nodes([focus["target"]]), "independent_reviewer"))
    if run_step:
        if not count:
            return result(step("reconcile_batch", "No eligible Core candidate for this existing Orca Task."))
        return result(run_step)
    if groups:
        group = groups[0]
        ids = group["task_ids"]
        if (not isinstance(ids, list) or not 2 <= len(ids) <= min(slots, count)
                or not all(isinstance(i, str) and re.fullmatch(r"[A-Z][A-Z0-9-]*", i) for i in ids)
                or len(set(ids)) != len(ids) or group["recommended_subagents"] != len(ids) - 1
                or group["isolation"] not in ("separate-worktrees", "shared-read-only")):
            raise ValueError("Inconsistent Core group. Inspect the authoritative project.")
        if not set(ids).issubset(ready):
            raise ValueError("Parallel group no longer matches Core eligibility.")
        report["first_group"] = ids
        gate = group["join_gate"]
        if gate is not None:
            check_nodes([*ids, gate])
        report["join_gate"] = gate
        if group["isolation"] == "separate-worktrees" and isolated_writers < len(ids):
            return result(step("serial", "Follow group order serially until writer isolation is confirmed.", ids[:1]))
        report["worker_ceiling"] = len(ids) - 1
        return result(step("parallel", "Confirm scopes and join, retain one task and isolate each writer.", ids))
    if count:
        serial = read("--ready", "pyramid-query-v1")
        if serial["query"] != "ready" or not serial["tasks"]:
            raise ValueError("No serial target matches Core's candidate count.")
        task = serial["tasks"][0]
        if task["id"] not in ready or task["availability"] not in ("ready", "needs-rework"):
            raise ValueError("Core serial eligibility changed. Refresh before assigning.")
        if task["availability"] == "needs-rework":
            return result(step("repair", "Reproduce the authorized defect before repair.", [task["id"]], "author"))
        if task["kind"] == "audit":
            return result(step("run_join", "Test the combined scenario and retain evidence for review.",
                               [task["id"]], "verifier"))
        return result(step("serial", "Take the next eligible task. Reserve its independent check.", [task["id"]]))
    return result(step("resolve_dependencies", "Inspect blockers, pending checks and gate readiness."))


def _intake(binding, prior, link_run):
    """Validate one locked binding before reading a Run or publishing its result."""
    query = binding.query
    advertised = capabilities(binding.run)
    required = ("--status", "--summary", "--continuation", "--parallel-ready", "--pending-audits",
                "--ready", "--node", "--audit-readiness")
    if any(not advertised["inspect " + key] for key in required):
        raise ValueError("Missing required Core inspection capability.")
    if prior and not (advertised["inspect --identity"] and advertised["inspect --prior"]):
        raise ValueError("Runtime cannot compare the prior worktree. Reconcile the binding manually.")
    if binding.version == "5.4.0" and not advertised["inspect --identity"]:
        raise ValueError("Missing Core identity capability. Check the project binding.")
    if not advertised["inspect --rules"] and (
            "rules" in binding.state or binding.plan.get("rule_proposals")):
        raise ValueError("Recorded or proposed rules require a rule-capable Core. Preserve the binding.")

    facts = cache(query)
    # Early V3 can lack a published head. Core supplies the read context,
    # but cannot establish that state and unbound events belong together.
    if binding.head is None:
        validated = facts("validate")
        if validated["valid"] is not True or validated["project_format_version"] != 3:
            raise ValueError("Core cannot validate early V3 history.")
        context = validated["context"]
    else:
        context = binding.head["context"]
    observed = identity(query, binding.project, context, prior) if advertised["inspect --identity"] else None
    if observed and link_run and not prior:
        raise ValueError("Match the original worktree with --prior before linking a Run.")
    if facts("validate")["valid"] is not True or facts("validate")["context"] != context:
        raise ValueError("Core cannot validate the current plan and head.")
    rules = rule_view(facts, context, binding.state) if advertised["inspect --rules"] else {"status": "unsupported"}
    return facts, advertised, context, observed, rules


ROOT_CHECK = "Verify the original root with its coordinator first. No claim, dispatch or takeover until confirmed."


def _restrict_handoff(summary, *, has_head, compared):
    """Keep local observations distinct from permission to continue prior work."""
    handoff = summary["handoff"]
    holds = []
    if not has_head:
        holds.append("Missing head.json. Local facts only. The owner must reconcile state "
                     "and event history before any work, review or closure.")
    if summary.get("run_observation") == "not_read":
        if not compared:
            holds.append("Core cannot confirm continuity with the original root.")
        holds.append("Run not read. The original coordinator must check tasks and pending questions "
                     "in the original chat.")
    if holds:
        handoff = step("resolve_hold", " ".join(holds))
        summary["worker_ceiling"] = 0
    if not compared:
        # Keep the candidate category and capacity visible, without an imperative
        # to act on a plain copy that could pass every local Core check.
        informational = {"resolve_hold", "inactive", "recover_batch", "reconcile_batch",
                         "recover_run", "inspect_detail", "resolve_dependencies"}
        detail = handoff["reason"] if handoff["action"] in informational else "Local candidate only."
        handoff = {**handoff, "requires_original_root": True, "reason": f"{ROOT_CHECK} {detail}"}
    summary.update(head_present=has_head, handoff=handoff, advice=handoff["reason"])


def check(args):
    if args.watch and not args.run:
        raise ValueError("Use --watch with --run.")
    check_nodes([*args.batch, *([args.join] if args.join is not None else [])])
    if args.join is not None and not args.batch:
        raise ValueError("Supply the saved --batch members with --join.")
    slots = min(args.budget, args.capacity) - args.occupied
    if min(args.occupied, args.isolated_writers) < 0 or slots < 1:
        raise ValueError("Check staffing counts. One coordinator slot must remain.")
    prior = args.prior.expanduser().absolute() if args.prior else None
    project, runtime = args.project.expanduser(), args.runtime.expanduser()
    run_step = None
    if args.run is not None:
        # Authorize the binding before touching Orca. Never wait on an external
        # Run with the project locked. No Run can be linked to unpublished state.
        with reader(project, runtime, prior) as initial:
            _, advertised, context, observed, rules = _intake(initial, prior, link_run=True)
            baseline = (advertised, context, observed, rules)
        # A local project may be a copy. Only a successful Core comparison
        # with the authorized original observation can link it to a Run.
        if initial.head is not None and prior is not None and observed is not None:
            run_step = observe(args.run, args.watch)

    with reader(project, runtime, prior) as binding:
        if args.run is not None and initial.fingerprint != binding.fingerprint:
            raise ValueError("Project or runtime changed during the Run read. Discard this preview.")
        # Use a fresh query cache and repeat identity, context, capabilities and
        # rule checks, including inputs outside the canonical project files.
        facts, advertised, context, observed, rules = _intake(binding, prior, link_run=args.run is not None)
        if args.run is not None and baseline != (advertised, context, observed, rules):
            raise ValueError("Core binding changed during the Run read. Reconcile before handoff.")
        query = binding.query
        summary = preview(facts, slots, args.isolated_writers, batch=args.batch, join=args.join, run_step=run_step)
        enrich(facts, summary, binding, advertised, slots)
        if args.run is not None:
            # An empty result is still an observation. Only None means skipped.
            summary["run_observation"] = "not_read" if run_step is None else "observed"
        _restrict_handoff(summary, has_head=binding.head is not None, compared=prior is not None)
        if (rules["status"] == "observed" and rules["active"]
                and rule_view(query, context, binding.state) != rules):
            raise ValueError("Rules changed during preview. Verify the sources again.")
        if observed and identity(query, binding.project, context, prior) != observed:
            raise ValueError("Project identity changed during inspection. Check the worktree again.")
        return {
            "schema": "pyramid-crew-preview-v1", "authority": "advisory_only",
            "runtime_version": binding.version, "project_runtime_version": binding.manifest["runtime_version"],
            "runtime_pin": binding.pinned,
            "advertised": advertised, "rules": rules,
            "identity_observation": "verified_live" if observed else "unsupported",
            "worktree": observed[1] if observed else "unknown",
            "location_ref": observed[2] if observed else None,
            "history_observation": observed[3] if observed else "unknown",
            "continuity": "continuous" if prior else "not_compared",
            **summary,
            "before_action": ("" if prior else ROOT_CHECK + " ") + (
                "Verify host, original root, ownership, rules and current inputs. Refresh Core guards."),
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, type=Path, help="Existing V3 project root")
    parser.add_argument("--runtime", type=Path, default=Path(__file__).resolve().parent / "pyramid-task",
                        help="Trusted plugin or models pin directory (default: bundled pyramid-task)")
    parser.add_argument("--prior", type=Path, help="Authorized prior Core identity JSON and its recorded root")
    parser.add_argument("--budget", type=int, default=3, help="User limit including coordinator")
    parser.add_argument("--capacity", type=int, default=3, help="Host limit including coordinator")
    parser.add_argument("--occupied", type=int, default=0, help="Reserved slots excluding coordinator")
    parser.add_argument("--isolated-writers", type=int, default=0,
                        help="Confirmed isolated worktrees including the retained writer")
    parser.add_argument("--batch", action="append", default=[], metavar="NODE", help="Prior batch member (repeat)")
    parser.add_argument("--join", metavar="GATE", help="Saved Core join gate for that batch")
    parser.add_argument("--run", help="Inspect an authorized local Orca Run with a continuous --prior and published head")
    parser.add_argument("--watch", action="append", default=[], metavar="TASK", help="Outstanding Orca Task (repeat)")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        report = check(args)
    except (OSError, RuntimeError, subprocess.SubprocessError, KeyError, TypeError,
            AttributeError, IndexError, json.JSONDecodeError, UnicodeError):
        parser.exit(1, "Crew check stopped. Cannot verify the runtime or project response.\n")
    except ValueError as exc:
        parser.exit(1, f"Crew check stopped. {exc}\n")
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        handoff = report["handoff"]
        print(report["advice"])
        if report.get("run_observation") == "observed":
            print("Run observed. Verify the latest Dispatch in the original chat.")
        print("Read-only preview.", handoff["action"], "·", handoff["owner"], "·",
              ", ".join(handoff["targets"]) or "—")
        print("Slots including coordinator:", report["slots_including_coordinator"],
              "· Candidates:", report["candidates"], "· Continuations:", report["continuations"],
              "· Pending audits including locked:", report["pending_audits_including_locked"])
        print("First Core group:", ", ".join(report["first_group"]) or "—",
              "· Worker ceiling:", report["worker_ceiling"])
        print("Runtime:", report["runtime_version"], "· Worktree:", report["worktree"],
              report["location_ref"] or "—",
              "· Identity:", report["identity_observation"], "· Continuity:", report["continuity"])
        if report["serial_reasons"]:
            print("Serial constraints:", ", ".join(report["serial_reasons"]))
        print("History:", report["history_observation"], "· Intent:", report["intent"],
              "· Next outcome:", report["next_outcome"] or "—",
              "· Rules:", report["rules"]["status"], "· Route:", report["routing"]["status"])
        print("Awaiting verification:", ", ".join(report["awaiting_verification"]) or "—")
        for node, audit in report["audit_readiness"].items():
            print("Audit readiness:", node, "· Ready:", audit["ready"], "· Blockers:", audit["blockers"], ", ".join(audit["reasons"]))
        for gate in report["pending_gates"]:
            print("Pending gate:", gate["node"], "· Prerequisites:", ", ".join(gate["blocked_by"]) or "—")
        print("Advertised:", ", ".join(k for k, v in report["advertised"].items() if v) or "—")
        print(report["before_action"].removeprefix(ROOT_CHECK + " "))


if __name__ == "__main__":
    main()
