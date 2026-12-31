"""A fresh process loads one reviewed Core revision and a private disposable project."""
import json
import os
from pathlib import Path
import sys
from unittest.mock import patch

HERE = Path(__file__).resolve().parent
TESTS = HERE.parent
sys.path[:0] = [str(TESTS), str(TESTS.parent)]
from cr01.baseline import PIN, require
from test_core_profiles import private_env, runtime

LATEST = "90fec01ab8e422b180fbd572c6d499f63f71e6a0"
REVISIONS = {key: rev for rev in (PIN, LATEST) for key in (rev, rev[:10])}
TASK, ENTRY, GATE, OUTCOME = "TASK-101", "TASK-102", "GATE-290", "OUTCOME-010"
ACTORS = {TASK: "coordinator", ENTRY: "builder", GATE: "tester"}


def save(path, data):
    path.write_text(json.dumps(data, sort_keys=True), encoding="utf-8")
    return path


def audit_record(node, reference, failure=None):
    check = dict(id="observed", result="passed", evidence=[reference])
    if failure:
        check.update(result="failed", failure_class=failure, source="public query",
                     criterion=f"AC-{node.split('-')[1]}-01",
                     missing_facts=["fresh query"] if failure == "proof_gap" else [],
                     resume_when="All 100 IDs and contents match after both retries.")
    return dict(schema="audit-result-v1", target=node, checks=[check],
                affected_claims=[node], result="fail" if failure else "pass",
                recommended_action={"proof_gap": "block", "implementation_defect": "repair"}.get(failure, "advance"))


def result_record(packet, files, proof):
    return dict(schema="agent-result-v1", task=packet["task"], outcome="implemented",
                changed_files=files, discovered_risks=[], suggested_graph_changes=[], checks=[],
                acceptance_evidence=[dict(criterion=c["id"], result="passed", reference=proof)
                                     for c in packet["acceptance_criteria"]])


class Core:
    """Use Pyramid's own CLI parser, dispatcher, guards, receipt checks and storage."""

    def __init__(self, temp, revision):
        self.box = temp.resolve()
        self.project = self.box / "project"
        self.project.mkdir()
        self.plugin = runtime(revision, self.box)
        require(json.loads((self.plugin / ".codex-plugin/plugin.json").read_bytes())["version"] == "5.4.0",
                "Expected reviewed Core 5.4.0")
        env = private_env(self.box)
        os.environ.clear()
        os.environ.update(env)
        sys.path.insert(0, str(self.plugin / "scripts"))
        import pyramid
        import pyramid_cli_models
        import pyramid_stage_runner
        self.parser = pyramid.build_parser()
        self.run = pyramid.run
        self.error = pyramid.PyramidError
        # Fail closed even if a supposed read accidentally asks a host to run.
        for module in (pyramid_cli_models, pyramid_stage_runner):
            patch.object(module, "run_worker", side_effect=AssertionError("external model forbidden")).start()

    def __call__(self, *args):
        parsed = self.parser.parse_args([*map(str, args), "--project", str(self.project), "--json"])
        result, code = self.run(parsed)
        if args[:2] == ("models", "pending-checks") and code == 1:
            require(any(c.get("interruption") or c["status"] == "retryable" for c in result["stage_checks"]),
                    "Check scan failed without a saved interruption")
        else:
            require(code == 0, f"{args[0]} failed")
        return result

    def inspect(self, *args):
        return self("inspect", *args)

    def take(self, node, guard):
        packet = self("take", "--node", node, "--actor", ACTORS[node], "--expected-guard", guard)["packet"]
        require(packet["task"] == node and self.guard(packet) != guard, "Missing fresh post-take guard")
        return packet

    def ready(self, node):
        row, = [r for r in self.inspect("--ready")["tasks"] if r["task"] == node]
        return self.take(node, row["mutation_guards"]["task"])

    @staticmethod
    def guard(packet):
        return packet["mutation_guards"]["task"]

    def update(self, packet, path=None):
        node = packet["task"]
        args = ["implemented", "--result", path] if path else ["release"]
        return self("update", "--node", node, "--actor", ACTORS[node],
                    "--expected-guard", self.guard(packet), "--status", *args)

    def audit(self, node, file):
        ready = self.inspect("--audit-readiness", node)
        verdict = json.loads(Path(file).read_bytes())["result"]
        require(ready["ready"] or verdict == "fail", f"Audit blocked for {node}")
        return self("audit", "--node", node, "--actor", "independent", "--expected-guard", ready["audit_guard"],
                    "--result", verdict, "--evidence", file)


def split_plan(plugin, conflict=False):
    """Keep CR01's public oracle and separate the two implementation claims."""
    plan = json.loads((TESTS / "cr01/plan.json").read_bytes())
    template = json.loads((plugin / "assets/example-plan.json").read_bytes())
    intent, task = plan["nodes"]
    intent["wave"] = 3
    outcome, gate = template["nodes"][1], template["nodes"][-1]

    def describe(node, label, kind):
        suffix = node["id"].split("-")[1]
        node.update(title=label, summary=label,
                    acceptance_criteria=[dict(id=f"AC-{suffix}-01", description=label)],
                    required_evidence=[dict(id=f"EVREQ-{suffix}-01", type=kind, description=label)])

    describe(outcome, "All 100 IDs and values survive interrupted and repeated import", "composition-audit")
    describe(gate, "Exercise normal, crash, resume, repeat and corrupt public output", "integration-test")
    gate.update(wave=1, agent=dict(intent["agent"], required_context=["storage.py", "resume.py"],
                                  deliverables=["independent query report"]))
    outcome.update(wave=2)
    plan["nodes"] = [intent, outcome, gate]
    plan["edges"] = [
        {"from": OUTCOME, "to": intent["id"], "type": "contributes-to"},
        {"from": intent["id"], "to": OUTCOME, "type": "validation-requires"},
        {"from": GATE, "to": OUTCOME, "type": "contributes-to"},
        {"from": OUTCOME, "to": GATE, "type": "validated-by"},
    ]
    for node, path, label in [(TASK, "storage.py", "Persist each row and expose the last zero-based index"),
                              (ENTRY, "resume.py", "Resume a suffix from the supplied offset")]:
        agent = dict(task["agent"], allowed_write_scope=[path], commands=[], deliverables=[path])
        if conflict:
            agent["generated_outputs"] = [dict(pattern="build/index", asset_ids=["ASSET-INDEX"])]
        part = dict(task, id=node, level=2, agent=agent, workstream=path[:-3])
        describe(part, label, "automated-test")
        plan["nodes"].append(part)
        plan["edges"].extend([{"from": node, "to": OUTCOME, "type": "contributes-to"},
                              {"from": GATE, "to": node, "type": "integration-requires"}])
    return plan
