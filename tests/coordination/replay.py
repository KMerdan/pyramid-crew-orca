"""Scripted offline replay on real Core. Never calls Orca, a provider or a Monitor."""
import argparse
from collections import Counter
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic

from fixture import (ACTORS, Core, ENTRY, GATE, HERE, LATEST, OUTCOME, REVISIONS, TASK, TESTS,
                     audit_record, require, result_record, save, split_plan)
from cr01 import retry
from cr01.baseline import sha
from crew_check import preview
from orca_run import completion_step, reduce_run

CR01 = TESTS / "cr01"
UNIT = {
    TASK: "from io import BytesIO; from storage import last_index; "
          "assert last_index(BytesIO()) == -1 and last_index(BytesIO(b'a\\nb\\n')) == 1",
    ENTRY: "from resume import remaining; assert remaining([1, 2, 3], 2) == [3] and remaining([], 0) == []",
}
PYTHON = [sys.executable, "-B"]
RUN, ASSIGNMENT, DISPATCH = "run_000000000001", "task_000000000001", "ctx_000000000001"


def command(cwd, *args, data=None, code=0):
    result = subprocess.run(args, cwd=cwd, input=data, capture_output=True, timeout=30)
    require(result.returncode == code, f"{Path(args[0]).name} returned {result.returncode} instead of {code}")
    return result.stdout


def exercise(core, small=False):
    work = core.box / "rows"
    program = "retry.py" if small else "resume.py"

    def run(stop=0):
        args = [work, str(stop)]
        if small:
            args = ["--work", work, "run"] + (["--stop-after", "50"] if stop else [])
        command(core.project, *PYTHON, program, *args, code=75 if stop else 0)
        return command(core.project, *PYTHON, CR01 / "retry.py", "--work", work, "query")

    retry.reset(work)
    normal = run()
    require(normal == (work / "expected.jsonl").read_bytes(), "Normal import failed")
    retry.reset(work)
    require(run(50) == b"".join(normal.splitlines(keepends=True)[:50]), "Unexpected durable prefix")
    restart = run()
    again = run()
    (core.box / "restart.jsonl").write_bytes(restart)
    report = {key: retry.check(file) for key, file in [
        ("restart", (core.box / "restart.jsonl")), ("repeat", work / "output.jsonl"),
        ("duplicate", work / "duplicate.jsonl"), ("mismatch", work / "mismatch.jsonl")]}
    require(report["duplicate"]["duplicates"] == ["050"] and report["duplicate"]["missing"] == ["051"]
            and report["mismatch"]["mismatched"] == ["073"], "Corrupt output escaped")
    return dict(normal=100, interrupted=50, passed=normal == restart == again, **report)


def paused(core, packet):
    """Pause only the retained author. Never take over a live sibling."""
    node = packet["task"]
    handoff = dict(schema="pyramid-handoff-draft-v1", summary="Waiting for a checkpoint answer",
                   progress=["Checked baseline"], changed_files=[], changed_assets=[], checks=[],
                   decisions=[], assumptions=[], blockers=[], risks=["No integration evidence yet"],
                   next_steps=["Confirm offset and apply patch"], recommended_first_action="Review pending question",
                   context_references=["storage.py"], external_session_refs=[], running_resources=[])
    core("pause", "--node", node, "--actor", ACTORS[node], "--reason", handoff["summary"],
         "--mode", "hold", "--resume-minutes", "60", "--handoff", save(core.box / "pause.json", handoff),
         "--expected-guard", core.guard(packet))
    state = core.inspect("--paused")
    return core("resume", "--node", node, "--actor", ACTORS[node], "--expected-context", state["context"]["id"],
                "--expected-version", state["graph_version"])["packet"]


def claim_group(core, group):
    packets = []
    try:
        for row in group["tasks"]:
            packets.append(core.take(row["task"], row["claim_guard"]))
    except core.error:
        for packet in packets:
            core.update(packet)
        raise
    return packets


def patch_for(core, packet, unexpected=False):
    """Use two actual isolated Git worktrees with the same empty input tree."""
    node = packet["task"]
    writer = core.box / node
    command(core.project, "git", "worktree", "add", "--orphan", "-b", node, writer)
    name, = packet["allowed_write_scope"]
    source = (HERE / name).read_bytes()
    if node == ENTRY:
        # Inject the old count-only path, including its off-by-one error, in the first patch only.
        correct = b"offset = next_offset(sink, rows)"
        require(source.count(correct) == 1, "Cannot inject the intended retry fault")
        source = source.replace(correct, b"offset = storage.last_index(sink)")
    (writer / name).write_bytes(source)
    if unexpected:
        (writer / "unexpected").write_text("outside scope")
    command(writer, *PYTHON, "-c", UNIT[node])
    command(writer, "git", "add", ".")
    paths = command(writer, "git", "diff", "--cached", "--name-only").decode().splitlines()
    require(paths == [name] and not (writer / ".pyramid").exists(), "Unexpected write")
    return command(writer, "git", "diff", "--cached", "--binary")


class Replay:
    def __init__(self, core, scenario, mode):
        self.core, self.mode = core, mode
        self.rows = []
        self.handled = set()
        self.previous_candidate = None
        self.batch, self.join = [], None
        self.metrics = dict(mode=mode, scenario=scenario, transport="scripted", budget=3, native_workers=0,
                            usage=None, native_wait_s=None, observer=None, timeline=self.rows,
                            merged=Counter(), handoff_s=[], decisions=[], rework=0, checks=0)
        self.start = monotonic()

    def event(self, event, **facts):
        self.rows.append(dict(event=event, elapsed_s=round(monotonic() - self.start, 6), **facts))

    def decision(self, expected, slots=3):
        if self.mode == "crew":
            step = preview(self.core, slots, 2, batch=self.batch, join=self.join)["handoff"]
            self.metrics["decisions"].append(step["action"])
            require(step["action"] == expected, f"Expected {expected}, got {step}")

    def submit(self, packet, reference, files=()):
        self.core.update(packet, save(self.core.box / "result.json", result_record(packet, list(files), reference)))
        self.event("implemented", node=packet["task"])

    def review(self, node, reference, failure=None):
        result = self.core.audit(node, save(self.core.box / "audit.json", audit_record(node, reference, failure)))
        self.event("audit", node=node, result=result["status"])
        require(result["status"] == ("fail" if failure else "pass"), "Unexpected audit outcome")

    def inspect_report(self, candidate, proof):
        """Measure scripted receipt-to-decision time only. The actual Core submission follows."""
        key = f"msg_{len(self.handled) + 1:012x}"
        payload = dict(dispatchId=DISPATCH, taskId=ASSIGNMENT, outcome="succeeded")
        message = dict(type="worker_done", run_id=RUN, id=key, payload=json.dumps(payload))
        latest = dict(run_id=RUN, task_id=ASSIGNMENT, id=DISPATCH, status="completed")
        start = monotonic()
        self.event("report", candidate=candidate, check_exit=0 if proof["passed"] else 1)
        current = digest(self.core)
        if self.mode == "crew":
            def match(receipt, observed):
                return completion_step(RUN, ASSIGNMENT, DISPATCH, receipt, latest=latest,
                                       candidate=current, observed=observed, handled=self.handled)["action"]
            require(match(message, candidate) == "inspect_result", "Missing report")
        require(current == candidate and key not in self.handled, "Stale or duplicate report")
        require(proof["passed"] == (proof["restart"]["ok"] and proof["repeat"]["ok"]), "Bad verdict")
        self.metrics["handoff_s"].append(round(monotonic() - start, 6))
        self.handled.add(key)
        if self.mode == "crew":
            require(match(message, candidate) == "recover_run", "Duplicate report escaped")
            if self.previous_candidate is not None:
                fresh = dict(message, id="msg_ffffffffffff")
                require(candidate != self.previous_candidate and match(fresh, candidate) == "inspect_result",
                        "Control report did not match")
                require(match(fresh, self.previous_candidate) == "recover_run", "Stale candidate escaped")
        self.previous_candidate = candidate
        self.event("decision", accepted_for_review=proof["passed"], owner="independent")

    def small(self):
        core = self.core
        self.decision("serial")
        packet = core.ready(TASK)
        self.batch = [TASK]
        self.metrics["assignments"] = 1
        for path in packet["allowed_write_scope"]:
            shutil.copyfile(CR01 / path, core.project / path)
        command(core.project, *PYTHON, "-m", "unittest", "test_retry")
        self.submit(packet, "CR01 unit suite", packet["allowed_write_scope"])
        self.decision("review")
        proof = exercise(core, small=True)
        require(proof["passed"], "Single-task journey failed")
        self.event("public query", candidate=digest(core), **proof)
        self.inspect_report(digest(core), proof)
        self.review(TASK, digest(core))

    def pair(self, recovery):
        core = self.core
        self.decision("parallel")
        group, = core.inspect("--parallel-ready", "--max-agents", 3)["groups"]
        self.batch, self.join = group["task_ids"], group["join_gate"]
        require(self.batch == [TASK, ENTRY] and self.join == GATE and group["isolation"] == "separate-worktrees",
                "Unexpected first group")
        self.event("batch", **{k: group[k] for k in ("id", "task_ids", "join_gate", "shared_inspections",
                                                     "effective_refresh_boundary", "recommended_subagents")})
        packets = claim_group(core, group)
        self.metrics["assignments"] = len(packets)
        patches = [patch_for(core, packet) for packet in packets]
        if recovery:
            self.reconcile(packets, patches, group)
        for packet, patch in zip(packets, patches):
            node = packet["task"]
            name, = packet["allowed_write_scope"]
            command(core.project, "git", "apply", "--check", "-", data=patch)
            command(core.project, "git", "apply", "-", data=patch)
            self.metrics["merged"][sha(patch)] += 1
            self.submit(packet, sha(patch), [name])
        original = digest(core)
        for node in self.batch:
            self.decision("review")
            command(core.project, *PYTHON, "-c", UNIT[node])
            self.review(node, original)
        if recovery:
            saved = json.loads((core.box / "group.json").read_bytes())
            self.batch, self.join = saved["task_ids"], saved["join_gate"]
            require(all(core.inspect("--node", node)["verification"] == "passed" for node in self.batch),
                    "Original members need verification")
            require(digest(core) == original and not core.inspect("--continuation")["nodes"], "Join drift")
            self.event("restart before join", owner="coordinator", reused=self.batch, candidate=original)
        self.gate(original, broken=True)
        self.repair(original)
        self.gate(digest(core), broken=False)
        self.review(OUTCOME, digest(core))

    def gate(self, candidate, broken):
        core = self.core
        self.decision("run_join")
        packet = core.ready(self.join)
        # The gate executor must deliver the test report, regardless of its verdict.
        proof = exercise(core)
        require(proof["passed"] != broken and digest(core) == candidate, "Joint outcome or candidate changed")
        if broken:
            require(proof["restart"]["duplicates"] == ["050"], "Missing boundary defect")
        self.event("joint query", candidate=candidate, **proof)
        self.submit(packet, "joint query " + candidate)
        self.decision("joint_review")
        self.inspect_report(candidate, proof)
        self.review(self.join, "duplicate 050 " + candidate if broken else candidate,
                    "implementation_defect" if broken else None)

    def repair(self, original):
        core = self.core
        require(not core.inspect("--summary")["closure_ready"], "Defect allowed closure")
        summary = core.inspect("--summary")
        core("reopen", "--node", ENTRY, "--actor", "coordinator", "--reason", "Duplicate 050 on resume",
             "--expected-version", summary["graph_version"], "--expected-context", summary["context"]["id"])
        self.decision("repair")
        packet = core.ready(ENTRY)
        require(digest(core) == original, "Changed repair baseline")
        shutil.copyfile(HERE / "resume.py", core.project / "resume.py")
        command(core.project, *PYTHON, "-c", UNIT[ENTRY])
        self.metrics["rework"] += 1
        self.submit(packet, digest(core), ["resume.py"])
        self.decision("review")
        self.review(ENTRY, digest(core))
        require(core.inspect("--node", TASK)["verification"] == "passed", "Unrelated proof lost")
        self.event("reuse", node=TASK, candidate=digest(core))

    def reconcile(self, packets, patches, group):
        core = self.core
        save(core.box / "group.json", group)
        patch = core.box / "unmerged.patch"
        patch.write_bytes(patches[0])
        draft = dict(summary="Unmerged storage change", recommended_first_action="Check pending question")
        core("checkpoint", "--node", TASK, "--actor", ACTORS[TASK], "--expected-guard", core.guard(packets[0]),
             "--delta", save(core.box / "delta.json", draft), "--keep", patch)
        pending = {n["node"]: n for n in self.core.inspect("--continuation")["nodes"]}
        require(all(pending[n]["owner"] == ACTORS[n] and pending[n]["lease_active"] for n in self.batch),
                "Lost author or lease")
        require(pending[TASK]["checkpoint_id"] and not (core.project / "storage.py").exists(), "Lost checkpoint")
        # Lose the in-memory patch. A fresh reader must find the same checkpoint
        # and lease. Compare the retained reference with the original local draft.
        expected = sha(patches[0])
        patches[0] = None
        detail = json.loads(command(core.project, *PYTHON, core.plugin / "scripts/pyramid.py", "inspect",
                                    "--project", core.project, "--continuation", TASK, "--full", "--json"))
        current, = detail["nodes"]
        saved = current["saved"]
        require(current["node"] == TASK and current["owner"] == ACTORS[TASK] and current["lease_active"]
                and saved["id"] == pending[TASK]["checkpoint_id"] and not saved["unavailable"],
                "Checkpoint no longer matches the author")
        copy, = saved["files"]
        retained = Path(copy["copy"]).resolve()
        require(retained.is_relative_to(core.box) and retained != patch and copy["sha256"] == expected
                and sha(retained.read_bytes()) == expected == sha(patch.read_bytes()), "Changed draft")
        patches[0] = patch.read_bytes()
        self.event("draft rechecked", owner=ACTORS[TASK], unmerged=expected)
        tasks = dict(runId=RUN, tasks=[])
        inbox = dict(messages=[])
        if self.mode == "crew":
            require(reduce_run(RUN, [ASSIGNMENT], tasks, inbox)["action"] == "recover_run", "Unconfirmed launch")
        self.event("unconfirmed dispatch", owner="coordinator", recover="check original request", unmerged=sha(patches[0]))
        tasks["tasks"].append(dict(id=ASSIGNMENT, status="dispatched", dispatchId=DISPATCH))
        inbox["messages"].append(dict(id="msg_000000000000", type="question", to="run:" + RUN,
                                      questionStatus="pending", handled=True,
                                      payload=json.dumps(dict(taskId=ASSIGNMENT, dispatchId=DISPATCH))))
        packets[0] = paused(self.core, packets[0])
        require(patch.read_bytes() == patches[0], "Draft changed during pause")
        if self.mode == "crew":
            require(reduce_run(RUN, [ASSIGNMENT], tasks, inbox)["action"] == "reply", "Question lost")
            require(reduce_run(RUN, [ASSIGNMENT], tasks, dict(messages=[]))["action"] == "wait_for_worker",
                    "Repeated answer")
        self.event("pending question", owner="coordinator", recover="reply on original thread")

    def run(self):
        core = self.core
        command(core.project, "git", "init", "--quiet")
        small = self.metrics["scenario"] == "small"
        plan = CR01 / "plan.json" if small else save(core.box / "plan.json", split_plan(core.plugin))
        self.event("start", plan=sha(plan.read_bytes()))
        core("create", "--actor", "coordinator", "--plan", plan)
        if small:
            self.small()
        else:
            self.pair(self.metrics["scenario"] == "recovery")
        self.decision("joint_review")
        self.review("INTENT-CR01", digest(core))
        summary = core.inspect("--summary")
        require(summary["closure_ready"] and summary["lifecycle"]["status"] == "active"
                and core("validate")["valid"], "Expected valid, fully audited, open intent")
        self.event("audited", candidate=digest(core))
        self.metrics["elapsed_s"] = self.rows[-1]["elapsed_s"]
        self.metrics["reports_processed"] = len(self.handled)
        return self.metrics


def digest(core):
    return sha(b"".join(p.name.encode() + b"\0" + p.read_bytes() for p in sorted(core.project.glob("*.py"))))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", choices=REVISIONS, default=LATEST)
    parser.add_argument("--scenario", choices=("small", "join", "recovery"), required=True)
    parser.add_argument("--mode", choices=("core", "crew"), default="crew")
    args = parser.parse_args()
    revision = REVISIONS[args.revision]
    with TemporaryDirectory(prefix="Crew replay ") as temp:
        result = Replay(Core(Path(temp), revision), args.scenario, args.mode).run()
        print(json.dumps(dict(revision=revision, **result), sort_keys=True))


if __name__ == "__main__":
    main()
