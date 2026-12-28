"""Preview Crew staffing from a trusted Pyramid Task runtime. Never claims or dispatches."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile


def capabilities(run):
    """Only advertise options the selected CLI lists. Never execute optional operations."""
    root = run("--help")
    inspect = run("inspect", "--help")
    models = run("models", "--help")

    def has(text, word):
        return re.search(r"(?<![\w-])" + re.escape(word) + r"(?![\w-])", text) is not None

    return {
        **{"inspect " + flag: has(inspect, flag) for flag in ("--identity", "--rules", "--snapshot")},
        "models run --coverage-gate": has(run("models", "run", "--help"), "--coverage-gate"),
        "coverage --collect": has(root, "coverage") and has(run("coverage", "--help"), "--collect"),
        **{"models " + cmd: has(models, cmd) for cmd in ("reselect", "activity", "pending-checks")},
    }


def live_identity(query):
    """A verified observation narrows ambiguity but never supplies ownership."""
    record = query("inspect", "--identity")
    if (record.get("schema") != "pyramid-identity-observation-v1"
            or record.get("authority") != "reference_only"
            or record.get("status") != "verified" or record.get("role") != "live"
            or not isinstance(record.get("guard"), str) or not record["guard"]):
        raise ValueError("Unverified or archived location. Reconcile the authoritative worktree first.")
    return record["guard"]


def preview(query, slots, isolated_writers):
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
    pending = read("--pending-audits", "pyramid-query-v1")
    frontier = read("--parallel-ready", "pyramid-parallel-frontier-v1", *budget)
    groups = frontier["groups"]
    count = frontier["candidate_count"]
    lifecycle = status["lifecycle"]
    if (pending["query"] != "pending-audits" or frontier["max_agents"] != slots
            or lifecycle not in ("active", "completed", "archived")
            or type(count) is not int or count < 0
            or not all(isinstance(items, list) for items in
                       (groups, continuation["nodes"], pending["nodes"]))):
        raise ValueError("Unsupported Core response. Check the selected runtime.")

    report = {
        "lifecycle": lifecycle, "slots_including_coordinator": slots,
        "isolated_writers": isolated_writers, "candidates": count,
        "continuations": len(continuation["nodes"]),
        "pending_audits_including_locked": len(pending["nodes"]),
        "first_group": [], "worker_ceiling": 0,
    }
    if lifecycle != "active":
        advice = "Respect the inactive intent. Check lifecycle before planning a successor."
    elif continuation["nodes"] or status["working"] or status["paused"]:
        advice = "Reconcile ownership, live dispatches, leases and preserved results first."
    elif status["closure_ready"] is True:
        advice = "Check the closure evidence and scope with the owner."
    elif (status["focus"] or {}).get("ready") is True:
        advice = "Review the focused audit and its current evidence before assigning more work."
    elif groups:
        group = groups[0]
        ids = group["task_ids"]
        if (not isinstance(ids, list) or not 2 <= len(ids) <= min(slots, count)
                or not all(isinstance(i, str) and re.fullmatch(r"[A-Z][A-Z0-9-]*", i) for i in ids)
                or len(set(ids)) != len(ids) or group["recommended_subagents"] != len(ids) - 1
                or group["isolation"] not in ("separate-worktrees", "shared-read-only")):
            raise ValueError("Inconsistent Core group. Inspect the authoritative project.")
        report["first_group"] = ids
        if group["isolation"] == "separate-worktrees" and isolated_writers < len(ids):
            advice = "Keep work serial until isolated worktrees and integration are confirmed."
        else:
            report["worker_ceiling"] = len(ids) - 1
            advice = "Review the first Core group, shared scopes and join. Retain one task."
    elif count:
        advice = "Inspect serial work. Core returned no parallel group."
    else:
        advice = "Inspect blockers, pending checks and gate readiness."
    return {**report, "advice": advice}


def check(args):
    slots = min(args.budget, args.capacity) - args.occupied
    if min(args.occupied, args.isolated_writers) < 0 or slots < 1:
        raise ValueError("Check staffing counts. One coordinator slot must remain.")
    project = args.project.expanduser().resolve()
    cli = args.runtime.expanduser().resolve() / "scripts" / "pyramid.py"
    if not project.is_dir() or not (project / ".pyramid/project.json").is_file():
        raise ValueError("Provide an existing V3 project. Do not create a missing workspace.")
    if not cli.is_file():
        raise ValueError("Use --runtime to select the project's trusted Pyramid Task runtime.")

    with tempfile.TemporaryDirectory(prefix="crew-check-") as work:
        def run(*command):
            result = subprocess.run(
                [sys.executable, "-E", "-s", "-B", "-X", "utf8", str(cli), *command],
                cwd=work, timeout=60, env={**os.environ, "PYRAMID_USAGE": "off"},
                capture_output=True, encoding="utf-8", stdin=subprocess.DEVNULL,
            )
            if result.returncode:
                raise ValueError("Core read failed. Check the pin, project health and compatibility.")
            return result.stdout

        def query(*command):
            return json.loads(run(*command, "--project", str(project), "--json"))

        advertised = capabilities(run)
        identity = live_identity(query) if advertised["inspect --identity"] else None
        summary = preview(query, slots, args.isolated_writers)
        if identity and live_identity(query) != identity:
            raise ValueError("Project identity changed during inspection. Check the worktree again.")
        return {
            "authority": "advisory_only",
            "advertised": advertised,
            "identity_observation": "verified_live" if identity else "unsupported",
            **summary,
            "before_action": "Verify host, identity, ownership and current inputs. Refresh Core guards.",
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", required=True, type=Path, help="Existing V3 project root")
    parser.add_argument("--runtime", type=Path, default=Path(__file__).resolve().parent / "pyramid-task",
                        help="Trusted plugin directory (default: bundled pyramid-task)")
    parser.add_argument("--budget", type=int, default=3, help="User limit including coordinator")
    parser.add_argument("--capacity", type=int, default=3, help="Host limit including coordinator")
    parser.add_argument("--occupied", type=int, default=0, help="Reserved slots excluding coordinator")
    parser.add_argument("--isolated-writers", type=int, default=0,
                        help="Confirmed isolated worktrees including the retained writer")
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    try:
        report = check(args)
    except (OSError, RuntimeError, subprocess.SubprocessError, KeyError, TypeError,
            AttributeError, json.JSONDecodeError, UnicodeError):
        parser.exit(1, "Crew check stopped. Cannot verify the runtime or project response.\n")
    except ValueError as exc:
        parser.exit(1, f"Crew check stopped. {exc}\n")
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print("Read-only preview.", report["advice"])
        print("Slots including coordinator:", report["slots_including_coordinator"],
              "· Candidates:", report["candidates"], "· Continuations:", report["continuations"],
              "· Pending audits including locked:", report["pending_audits_including_locked"])
        print("First Core group:", ", ".join(report["first_group"]) or "—",
              "· Worker ceiling:", report["worker_ceiling"])
        print("Identity observation:", report["identity_observation"])
        print("Advertised:", ", ".join(k for k, v in report["advertised"].items() if v) or "—")
        print(report["before_action"])


if __name__ == "__main__":
    main()
