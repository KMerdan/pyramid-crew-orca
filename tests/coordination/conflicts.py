"""Exercise capacity loss, competing claims and scope drift in disposable roots."""
import argparse
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from fixture import Core, ENTRY, LATEST, REVISIONS, TASK, require, save, split_plan
from replay import claim_group, command, patch_for, preview


def exercise(core):
    command(core.project, "git", "init", "--quiet")
    core("create", "--actor", "coordinator", "--plan", save(core.box / "plan.json", split_plan(core.plugin)))
    normal = preview(core, 3, 2)
    reduced = preview(core, 1, 2)
    isolated = preview(core, 3, 1)
    require(normal["first_group"] == [TASK, ENTRY] and normal["worker_ceiling"] == 1, "Wrong group")
    require(reduced["first_group"] == [] and reduced["worker_ceiling"] == 0
            and isolated["handoff"]["targets"] == [TASK] and isolated["worker_ceiling"] == 0,
            "Serial fallback failed")
    group, = core.inspect("--parallel-ready", "--max-agents", 3)["groups"]
    before = core.inspect("--summary")["graph_version"]
    # The other actor owns the second member after our frontier read.
    core("take", "--node", ENTRY, "--actor", "other", "--expected-guard", group["tasks"][1]["claim_guard"])
    try:
        claim_group(core, group)
    except core.error as error:
        require("guard" in str(error).lower(), "Unexpected claim error")
    else:
        raise AssertionError("Dispatched a partial group")
    pending, = core.inspect("--continuation")["nodes"]
    current = core.inspect("--parallel-ready", "--max-agents", 3)
    require(current["graph_version"] == before + 3 and pending["node"] == ENTRY and pending["owner"] == "other"
            and not current["groups"] and [n["task"] for n in current["serial_tasks"]] == [TASK],
            "Failed to release only this round's unstarted claim")
    require(not (core.box / ENTRY).exists() and not (core.box / TASK).exists(), "Launched after conflict")

    core.project = core.box / "shared"
    core.project.mkdir()
    command(core.project, "git", "init", "--quiet")
    plan = split_plan(core.plugin, conflict=True)
    core("create", "--actor", "coordinator", "--plan", save(core.box / "shared.json", plan))
    conflict = core.inspect("--parallel-ready", "--max-agents", 3)
    require(not conflict["groups"] and any("build/index" in r for r in conflict["conflicts"][0]["reasons"]),
            "Shared generated output not detected")
    packet = core.ready(TASK)
    try:
        patch_for(core, packet, unexpected=True)
    except RuntimeError as error:
        require(str(error) == "Unexpected write", "Wrong conflict")
    else:
        raise AssertionError("Accepted an out-of-scope patch")
    require((core.box / TASK / "unexpected").is_file() and not (core.project / "storage.py").exists()
            and not (core.project / "unexpected").exists(), "Lost patch or contaminated root")
    return dict(workers_after_conflict=0, competing_owner=pending["owner"], released=[TASK],
                capacities=[normal["worker_ceiling"], reduced["worker_ceiling"], isolated["worker_ceiling"]],
                serialized=conflict["conflicts"][0]["reasons"], scope="retained outside authoritative root")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", choices=REVISIONS, default=LATEST)
    revision = REVISIONS[parser.parse_args().revision]
    with TemporaryDirectory(prefix="Crew conflicts ") as tmp:
        print(json.dumps(dict(revision=revision, **exercise(Core(Path(tmp), revision))), sort_keys=True))
