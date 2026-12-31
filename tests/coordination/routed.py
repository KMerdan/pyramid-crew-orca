"""Exercise real automatic Check scheduling and receipts with a counted offline provider."""
import argparse
from collections import Counter
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from fixture import (Core, ENTRY, LATEST, REVISIONS, TASK, TESTS, audit_record, require, result_record, save, split_plan)
from crew_check import preview


class Host:
    """The two model adapter entry points are replaced before creating the test project."""

    def __init__(self, core):
        import pyramid_cli_models
        import pyramid_stage_runner
        self.core, self.calls, self.stages = core, Counter(), []
        pyramid_cli_models.run_worker = pyramid_stage_runner.run_worker = self.send

    def send(self, selection, prompt, project):
        role = selection["role"]
        self.calls[role] += 1
        if role == "check":
            if self.calls[role] == 1:
                # Simulate a concurrent scan while Core holds this node's Check lock.
                require(self.scan("--node", TASK)["status"] == "running", "Racing Check escaped")
            require(selection["operation"] == "audit" and selection["node"] in (TASK, ENTRY), "Wrong route")
            if self.reply == "denied":
                raise self.core.error("approval denied")
            if self.reply == "offline":
                raise self.core.error("host offline")
        model = selection["model"]
        return json.dumps(self.reply), dict(requested=model, effective=model, session="fixture",
                                            turn=str(self.calls[role]))

    def dispatch(self, operation, value, node=TASK):
        self.reply = value
        path = self.core.box / f"candidate-{self.core.project.name}-{sum(self.calls.values())}.json"
        args = ["--node", node]
        if operation == "plan":
            policy = dict(host="codex", roles=dict(plan="a", execute="b", check="c", advise="d"))
            args = ["--policy", save(self.core.box / "policy.json", policy)]
        self.core("models", "run", "--operation", operation, "--host", "codex",
                  "--input", TESTS / "cr01/plan.json", "--output", path, *args)
        return path

    def create(self, plan=None):
        path = self.dispatch("plan", plan or json.loads((TESTS / "cr01/plan.json").read_bytes()))
        self.core("create", "--plan", path, "--actor", "coordinator", "--mode", "greenfield")

    def stage(self, data, source, node=TASK):
        check, = data["stage_checks"]
        require(check["node"] == node, "Wrong Check target")
        self.stages.append(dict(node=node, source=source, state=check["status"], attempts=self.calls["check"]))
        return check

    def implement(self, reply, node=TASK):
        packet = self.core.ready(node)
        require(packet["model_route"]["role"] == "execute", "Missing Execute route")
        result = self.dispatch("work", result_record(packet, [], "synthetic query"), node)
        self.reply = reply
        return self.stage(self.core.update(packet, result), "implemented", node)

    def scan(self, *args):
        return self.stage(self.core("models", "pending-checks", "--host", "codex", *args), "pending")

    def decision(self):
        return preview(self.core, 3, 1, batch=[TASK])["handoff"]["action"]


def restart(core):
    """Use a new Python process and refuse any provider call, even on accidental cache misses."""
    script = """
import sys
sys.path.insert(0, sys.argv[1])
import pyramid, pyramid_cli_models, pyramid_stage_runner
def unexpected(*args, **kwargs):
    raise SystemExit(77)
pyramid_cli_models.run_worker = pyramid_stage_runner.run_worker = unexpected
sys.argv = ["pyramid", "models", "pending-checks", "--host", "codex", "--project", sys.argv[2], "--json"]
sys.exit(pyramid.main())
"""
    data = subprocess.check_output([sys.executable, "-B", "-c", script, core.plugin / "scripts", core.project],
                                   cwd=core.box, timeout=30)
    return json.loads(data)


def waiting(core, host):
    plan = split_plan(core.plugin)
    plan["edges"].append({"from": ENTRY, "to": TASK, "type": "validation-requires"})
    host.create(plan)
    delayed = host.implement(audit_record(ENTRY, "blocked"), ENTRY)
    require(delayed["status"] == "waiting" and host.calls["check"] == 0, "Bypassed prerequisite")
    ready = host.implement(audit_record(TASK, "storage"))
    host.reply = audit_record(ENTRY, "retry")
    triggered = host.stage(core.audit(TASK, ready["output"]), "audit", ENTRY)
    require(triggered["status"] == "ready" and host.calls["check"] == 2, "Lost dependent Check")
    status = core.audit(ENTRY, triggered["output"])
    require(status["status"] == "pass" and not status["stage_checks"], "Unexpected pending checks")
    return dict(checks=host.calls["check"], stages=host.stages, audit=status["status"])


def exercise(core, case):
    core.project = core.box / case
    core.project.mkdir()
    host = Host(core)
    if case == "waiting":
        return waiting(core, host)
    host.create()
    initial = case if case in ("denied", "offline") else audit_record(TASK, "initial", {
        "proof": "proof_gap", "defect": "implementation_defect"}.get(case))
    stage = host.implement(initial)
    require(core.inspect("--node", TASK)["execution"] == "implemented", "Check rolled back work")
    if case == "denied":
        require(stage["interruption"]["denied"] and host.scan()["status"] == "waiting" and
                host.scan("--node", TASK)["status"] == "waiting", "Refusal lost")
        require(host.calls["check"] == 1, "Unapproved Check retry")
        return dict(checks=1, stages=host.stages, audit="pending", owner="owner", resume="new decision")
    if case == "offline":
        require(stage["status"] == "retryable", "Expected interrupted Check")
        host.reply = audit_record(TASK, "restored host")
        stage = host.scan("--node", TASK)
    require(stage["status"] == "ready", "Check not ready")
    saved = host.stage(restart(core), "restart")
    require(saved["model_run"] == stage["model_run"] and saved["output"] == stage["output"], "Receipt replaced")
    require(host.scan("--node", TASK)["model_run"] == saved["model_run"], "Duplicate Check")
    old = saved["output"]
    if case == "stale":
        summary = core.inspect("--summary")
        core("reopen", "--node", TASK, "--actor", "coordinator", "--reason", "Candidate replaced",
             "--expected-context", summary["context"]["id"], "--expected-version", summary["graph_version"])
    else:
        status = core.audit(TASK, old)
    if case == "proof":
        require(status["status"] == "pending" and host.decision() == "collect_proof"
                and host.scan()["status"] == "waiting" and not core.inspect("--ready")["tasks"],
                "Proof gap lost or implementation repeated")
        fresh = host.dispatch("audit", audit_record(TASK, "fresh query"))
        status = core.audit(TASK, fresh)
    if case in ("defect", "stale"):
        require(host.decision() == "repair", "Wrong repair scope")
        fresh = host.implement(audit_record(TASK, "after repair"))
        try:
            core.audit(TASK, old)
        except core.error as error:
            require("verified check" in str(error) or "changed since" in str(error), "Unexpected rejection")
        else:
            raise AssertionError("Core accepted a superseded audit with a fresh guard")
        status = core.audit(TASK, fresh["output"])
    require(status["status"] == "pass" and status["stage_checks"] == [], "Unexpected audit sweep")
    require(host.calls["check"] == (1 if case == "same" else 2), "Unexpected Check count")
    require(host.calls["execute"] == (2 if case in ("defect", "stale") else 1), "Unexpected reimplementation")
    return dict(checks=host.calls["check"], executions=host.calls["execute"], stages=host.stages,
                stale_rejected=case in ("defect", "stale"), audit=status["status"], audit_sweep=status["stage_checks"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", choices=REVISIONS, default=LATEST)
    revision = REVISIONS[parser.parse_args().revision]
    with TemporaryDirectory(prefix="Crew Check ") as tmp:
        core = Core(Path(tmp), revision)
        cases = {case: exercise(core, case) for case in ("same", "stale", "proof", "defect", "denied", "offline", "waiting")}
        print(json.dumps(dict(revision=revision, provider="scripted", cases=cases), sort_keys=True))
