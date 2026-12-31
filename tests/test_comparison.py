"""Check paired scheduling, quality parity and visible incomplete attempts."""

from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.compare_coordination import SCENARIOS, aggregate, check_pair, schedule, valid_journey


def record(mode, candidate="same"):
    run = dict(revision="core", timeline=[
        dict(event="start", plan="plan"),
        dict(event="public query", candidate=candidate),
        dict(event="audit", node="TASK-101", result="pass"),
        dict(event="audited", candidate=candidate)],
        assignments=1, rework=0, checks=0, elapsed_s=3, handoff_s=[0.001])
    return dict(scenario="small", mode=mode, run=run)


class ComparisonTests(unittest.TestCase):
    def test_every_scenario_runs_in_both_orders(self):
        runs = list(schedule(4))
        self.assertEqual(len(runs), 24)
        for name in SCENARIOS:
            self.assertEqual([mode for _, case, mode in runs if case == name],
                             ["core", "crew", "crew", "core"] * 2)

    def test_incomplete_pair_stays_visible_without_timing_or_usage_credit(self):
        a, b = record("core"), dict(mode="crew", scenario="small", error="timeout")
        check_pair(a, b)
        self.assertEqual((a["error"], b["error"]), ("incomplete pair", "timeout"))
        for side in aggregate([a, b])["small"].values():
            self.assertEqual(side["incomplete"], 1)
            self.assertIsNone(side["median_elapsed_s"])
            self.assertIsNone(side["measured_tokens"])

    def test_same_sample_requires_same_audits_and_candidate(self):
        a, b = record("core"), record("crew")
        check_pair(a, b)
        c, d = record("core"), record("crew", "changed")
        check_pair(c, d)
        self.assertIn("error", d)
        for side in aggregate([a, b, c, d])["small"].values():
            self.assertEqual((side["completed"], side["incomplete"]), (1, 1))
            self.assertEqual(side["median_elapsed_s"], 3)
        e, f = record("core"), record("crew")
        f["run"]["timeline"][2]["result"] = "fail"
        check_pair(e, f)
        self.assertIn("error", e)

    def test_rejects_contradictory_evidence_and_reused_digest(self):
        clean = dict(ok=True, count=100, missing=[], duplicates=[], mismatched=[], unexpected=[], malformed_lines=[])
        broken = dict(clean, ok=False, count=101, duplicates=["050"])
        events = []
        for digest, passed, actual in [("a"*64, False, broken), ("b"*64, True, clean)]:
            events.extend([
                dict(event="joint query", normal=100, interrupted=50, passed=passed, candidate=digest,
                     restart=actual, repeat=actual, duplicate=dict(broken, count=100, missing=["051"]),
                     mismatch=dict(clean, ok=False, mismatched=["073"])),
                dict(event="report", candidate=digest, check_exit=int(not passed)),
                dict(event="decision", accepted_for_review=passed)])
        events.append(dict(event="audited", candidate=digest))
        self.assertTrue(valid_journey(events, False))
        self.assertFalse(valid_journey(events[:4] + events[5:], False))
        for index, key, value in [(3, "restart", broken), (3, "duplicate", clean),
                                  (4, "check_exit", 1), (4, "candidate", "a"*64),
                                  (0, "interrupted", 49), (2, "accepted_for_review", True)]:
            rows = deepcopy(events)
            rows[index][key] = value
            self.assertFalse(valid_journey(rows, False), (index, key))
        for index in (0, 1):
            events[index]["candidate"] = digest
        self.assertFalse(valid_journey(events, False))
