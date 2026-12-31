"""Alternate offline Core-only and Crew replays. Emit evidence even when a pair fails."""

import argparse
import json
import os
import re
from pathlib import Path
from statistics import median
import subprocess
import sys

REPLAY = Path(__file__).resolve().parents[1] / "tests" / "coordination" / "replay.py"
SCENARIOS = ("small", "join", "recovery")
MODES = ("core", "crew")


def schedule(pairs):
    for pair in range(pairs):
        for scenario in SCENARIOS:
            for mode in MODES[::1 if pair % 2 == 0 else -1]:
                yield pair + 1, scenario, mode


def valid_journey(timeline, small):
    """Require a report and decision on the same candidate after every complete query."""
    query = "public query" if small else "joint query"
    sequence = [e for e in timeline if e["event"] in ("public query", "joint query", "report", "decision")]
    expected = [True] if small else [False, True]
    if [e["event"] for e in sequence] != [query, "report", "decision"] * len(expected):
        return False
    clean = dict(ok=True, count=100, missing=[], duplicates=[], mismatched=[], unexpected=[], malformed_lines=[])
    broken = dict(clean, ok=False, count=101, duplicates=["050"])
    seen = set()
    for i, passed in enumerate(expected):
        result, report, decision = sequence[3*i:3*i+3]
        candidate = result["candidate"]
        if not (re.fullmatch("[0-9a-f]{64}", candidate) and candidate not in seen
                and result["normal"] == 100 and result["interrupted"] == 50
                and result["restart"] == result["repeat"] == (clean if passed else broken)
                and result["duplicate"] == dict(broken, count=100, missing=["051"])
                and result["mismatch"] == dict(clean, ok=False, mismatched=["073"])
                and result["passed"] is passed and decision["accepted_for_review"] is passed
                and report["candidate"] == candidate and report["check_exit"] == int(not passed)):
            return False
        seen.add(candidate)
    return timeline[-1]["candidate"] == candidate


def observe(scenario, mode, revision):
    try:
        process = subprocess.run(
            [sys.executable, "-B", REPLAY, "--revision", revision, "--scenario", scenario, "--mode", mode],
            capture_output=True, timeout=240, env={**os.environ, "PYRAMID_USAGE": "off"})
    except subprocess.TimeoutExpired:
        return {"error": "timeout"}
    if process.returncode:
        # Keep stderr out of portable reports. It can contain local workspace paths.
        sys.stderr.buffer.write(process.stderr)
        return {"error": "replay failed", "exit": process.returncode}
    try:
        run = json.loads(process.stdout)
        timeline = run["timeline"]
        audits = [(e["node"], e["result"]) for e in timeline if e["event"] == "audit"]
        queries = [e for e in timeline if e["event"] in ("joint query", "public query")]
        small = scenario == "small"
        required = [("TASK-101", "pass")]
        if not small:
            required.extend([("TASK-102", "pass"), ("GATE-290", "fail"), ("TASK-102", "pass"),
                             ("GATE-290", "pass"), ("OUTCOME-010", "pass")])
        required.append(("INTENT-CR01", "pass"))
        events = [e["event"] for e in timeline]
        signature(run)
        if not (run["scenario"] == scenario and run["mode"] == mode
                and run["revision"].startswith(revision) and run["transport"] == "scripted"
                and run["budget"] == 3 and run["native_workers"] == 0
                and run["checks"] == 0 and run["rework"] == (0 if small else 1)
                and run["assignments"] == (1 if small else 2)
                and run["reports_processed"] == len(queries) == len(run["handoff_s"])
                and 0 < run["elapsed_s"] and all(0 <= w <= run["elapsed_s"] for w in run["handoff_s"])
                and all(events.count(e) == int(scenario == "recovery")
                        for e in ("draft rechecked", "unconfirmed dispatch", "pending question", "restart before join"))
                and len(run["merged"]) == (0 if small else 2)
                and all(count == 1 for count in run["merged"].values())
                and valid_journey(timeline, small) and audits == required
                and timeline[-1]["event"] == "audited"):
            return {"error": "verification mismatch", "run": run}
        return {"run": run}
    except (ValueError, IndexError, KeyError, TypeError, AttributeError):
        return {"error": "invalid replay evidence"}


def signature(run):
    rows = run["timeline"]
    return (run["revision"], rows[0]["plan"], rows[-1]["candidate"],
            [(r["node"], r["result"]) for r in rows if r["event"] == "audit"],
            [r["candidate"] for r in rows if r["event"] in ("public query", "joint query")])


def aggregate(records):
    summary = {}
    for scenario in SCENARIOS:
        group = [r for r in records if r["scenario"] == scenario]
        summary[scenario] = {}
        for mode in MODES:
            attempts = [r for r in group if r["mode"] == mode]
            runs = [r["run"] for r in attempts if "error" not in r]
            waits = [value for r in runs for value in r["handoff_s"]]
            def total(key):
                return sum(r[key] for r in runs) if runs else None

            summary[scenario][mode] = dict(
                attempts=len(attempts), completed=len(runs), incomplete=len(attempts) - len(runs),
                median_elapsed_s=median(r["elapsed_s"] for r in runs) if runs else None,
                median_scripted_decision_s=median(waits) if waits else None,
                rework=total("rework"), routed_checks=total("checks"),
                assignments=total("assignments"), native_wait_s=None,
                duplicate_assignments=0 if runs else None,
                duplicate_checks=0 if runs else None, human_reminders=None,
                measured_tokens=None, estimated_tokens=None, unassigned_tokens=None)
    return summary


def check_pair(a, b):
    if any("error" in r for r in (a, b)):
        for r in (a, b):
            r.setdefault("error", "incomplete pair")
    elif signature(a["run"]) != signature(b["run"]):
        a["error"] = b["error"] = "different inputs, outputs or audit sequence"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pairs", type=int, default=2, help="Even number per scenario, at least two")
    parser.add_argument("--revision", default="90fec01ab8", choices=("90fec01ab8", "54710c4092"))
    args = parser.parse_args()
    if args.pairs < 2 or args.pairs % 2 or not os.getenv("PYRAMID_REPO"):
        parser.error("Set PYRAMID_REPO to a full Task checkout and choose an even pair count of at least two.")
    records = []
    for pair, scenario, mode in schedule(args.pairs):
        print(f"Pair {pair} {scenario} {mode}", file=sys.stderr, flush=True)
        row = dict(pair=pair, scenario=scenario, mode=mode, **observe(scenario, mode, args.revision))
        records.append(row)
        if len(records) % 2 == 0:
            check_pair(*records[-2:])
    print(json.dumps(dict(transport="scripted", summary=aggregate(records), samples=records),
                     sort_keys=True, indent=2))
    return int(any("error" in r for r in records))


if __name__ == "__main__":
    raise SystemExit(main())
