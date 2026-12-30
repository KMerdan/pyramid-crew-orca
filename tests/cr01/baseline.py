"""重放一次固定版本的 Core 编排，保存脱敏的命令、时间、退出码和行为证据。"""
import argparse
from contextlib import nullcontext
from datetime import datetime, timezone
import hashlib
import io
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
from time import monotonic
import zipfile


ROOT = Path(__file__).resolve().parent
PIN = "54710c40925420f76eda0ad239a3477824590d1d"
TASK = "TASK-101"
PY = [sys.executable, "-B"]
UNIT = ["-m", "unittest", "discover", "-s", ".", "-p", "test_retry.py", "-v"]
PRIVATE = ("HOME", "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_STATE_HOME",
           "XDG_RUNTIME_DIR", "TMPDIR", "PYRAMID_CHECKPOINT_DIR", "PYRAMID_INVENTORY_DIR",
           "PYRAMID_USAGE_DIR")


def utc():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def save(path, obj):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(obj, stream, indent=2, ensure_ascii=False, sort_keys=True)
        stream.write("\n")


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def replay(repo, out, temp, report, existing):
    env = dict(PATH=os.environ["PATH"], LANG="en_US.UTF-8", PYRAMID_USAGE="off",
               PYTHONDONTWRITEBYTECODE="1", PYTHONNOUSERSITE="1",
               GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1", GIT_OPTIONAL_LOCKS="0")
    for key in PRIVATE:
        (temp / key).mkdir(mode=0o700)
        env[key] = str(temp / key)
    project = temp / "project"
    project.mkdir()
    work = temp / "rows"
    runtime = temp / "plugins/pyramid-task"
    times = report["times"]
    commands = report["commands"]

    def redact(text):
        for value, token in [(str(temp), "$TMP"), (str(out), "$OUT"),
                             (str(repo), "$CORE"), (sys.executable, "python3")]:
            text = text.replace(value, token)
        return re.sub(r"(GUARD|CTX)-[A-Z0-9-]+", r"\1-REDACTED", text)

    def execute(name, argv, expected=0):
        entry = {"stage": name, "command": [redact(str(arg)) for arg in argv],
                 "started": utc(), "expected_exit": expected}
        commands.append(entry)
        before = monotonic()
        proc = subprocess.run(argv, cwd=project, env=env, capture_output=True, timeout=60)
        entry.update(ended=utc(), elapsed_s=round(monotonic() - before, 6), exit=proc.returncode,
                     stdout_sha256=sha(proc.stdout))
        if proc.stderr:
            entry["stderr"] = redact(proc.stderr.decode(errors="replace"))
        if proc.returncode != expected:
            entry["error"] = redact(proc.stdout[:1500].decode(errors="replace"))
            raise RuntimeError(f"{name} 退出 {proc.returncode}，预期 {expected}")
        return proc.stdout

    def core(name, action, *args):
        return json.loads(execute(name, [*PY, runtime / "scripts/pyramid.py", action,
                                         "--project", project, "--json", *args]))

    def sample(name, action, *args, code=0):
        raw = execute(name, [*PY, "retry.py", "--work", work, action, *args], code)
        if action == "query":
            (out / f"{name}.jsonl").write_bytes(raw)
            return raw
        value = json.loads(raw) if raw else None
        commands[-1]["result"] = value
        return value

    execute("初始化临时项目", ["git", "init", "--quiet"])
    snapshot = execute("读取固定版本", ["git", "--no-replace-objects", "-C", repo,
                       "archive", "--format=zip", PIN, "plugins/pyramid-task"])
    with zipfile.ZipFile(io.BytesIO(snapshot)) as archive:
        archive.extractall(temp)
    version = json.loads((runtime / ".codex-plugin/plugin.json").read_bytes())["version"]
    require(version == "5.4.0", "本体版本不符")
    report["core"] = {"revision": PIN, "version": version}
    shutil.copyfile(ROOT / "plan.json", temp / "plan.json")
    with (project / ".git/info/exclude").open("a", encoding="utf-8") as ignore:
        ignore.write("\n/.pyramid/local-v1/\n")
    if existing:
        prior = project / "existing.py"
        prior.write_bytes(b"EXISTING = True\n")
        report["existing_sha256"] = sha(prior.read_bytes())
    times["started"] = utc()
    start = monotonic()
    created = core("创建", "create", "--actor", "cr01", "--plan", temp / "plan.json")
    report["core"].update(mode=created["mode"], project_format=created["project_format_version"])
    expected_mode = "brownfield" if existing else "greenfield"
    require(created["project_format_version"] == 3 and created["mode"] == expected_mode,
            "项目模式与测试起点不符")
    require(core("初始校验", "validate")["valid"], "初始计划无效")
    frontier = core("查询可并行组", "inspect", "--parallel-ready", "--max-agents", "3")
    require(not frontier["groups"] and [t["task"] for t in frontier["serial_tasks"]] == [TASK],
            "单任务计划的编排结果已改变")
    fields = ("max_agents", "candidate_count", "parallel_task_count", "serial_tasks", "groups", "conflicts")
    report["frontier"] = {k: frontier[k] for k in fields}
    tasks = core("查询就绪任务", "inspect", "--ready")["tasks"]
    require([t["task"] for t in tasks] == [TASK], "就绪任务与计划不符")
    args = ["--node", TASK, "--actor", "cr01", "--scope-check"]
    packet = core("认领", "take", *args, "--expected-guard", tasks[0]["mutation_guard"])["packet"]
    files = ["retry.py", "test_retry.py"]
    require(packet["task"] == TASK and packet["allowed_write_scope"] == files
            and not packet.get("model_route"), "认领包与预期不符")
    report["core"]["claim"] = {k: packet[k] for k in ("task", "graph_version", "allowed_write_scope")}
    times["claimed"] = commands[-1]["ended"]
    for name in files:
        shutil.copyfile(ROOT / name, project / name)
    execute("候选单元测试", [*PY, *UNIT])
    tests = commands[-1].get("stderr", "")
    count = re.search(r"Ran (\d+) tests", tests)
    require(count and int(count[1]) > 0 and tests.rstrip().endswith("OK"), "单元测试未完整执行")
    report["unit"] = {"passed": int(count[1]), "failed": 0, "skipped": 0}

    sample("初始化正常路径", "reset")
    for case in ("input", "expected", "duplicate", "mismatch"):
        shutil.copyfile(work / f"{case}.jsonl", out / f"{case}.jsonl")
    expected = (out / "expected.jsonl").read_bytes()
    ids = [f"{n:03}" for n in range(1, 101)]
    require([json.loads(row) for row in expected.splitlines()] ==
            [{"id": i, "value": "SEED-" + i} for i in ids], "固定预期不符")
    require([json.loads(row) for row in (out / "input.jsonl").read_bytes().splitlines()] ==
            [{"id": i, "payload": "seed-" + i} for i in ids], "固定输入不符")

    def expect_check(name, *args, count=100, missing=(), duplicates=(), mismatched=()):
        ok = count == 100 and not (missing or duplicates or mismatched)
        actual = sample(name, "check", *args, code=0 if ok else 1)
        require(actual == dict(ok=ok, count=count, missing=list(missing), duplicates=list(duplicates),
                               mismatched=list(mismatched), unexpected=[], malformed_lines=[]),
                f"{name} 判定不符")

    def complete(name, before):
        result = sample(name, "run")
        require(result == dict(before=before, written=100 - before, count=100), "新增行数不符")
        require(sample(name + "-query", "query") == expected, "全部 100 行应与固定结果一致")
        expect_check(name + "-check")

    complete("normal", 0)
    sample("重置后开始故障路径", "reset")
    sample("预设中断", "run", "--stop-after", "50", code=75)
    partial = sample("partial-query", "query")
    require(partial == b"".join(expected.splitlines(keepends=True)[:50]), "第 50 行断点不符")
    expect_check("partial-check", count=50, missing=ids[50:])
    complete("restart", 50)
    complete("repeat", 100)
    expect_check("duplicate-check", out / "duplicate.jsonl", missing=["051"], duplicates=["050"])
    expect_check("mismatch-check", out / "mismatch.jsonl", mismatched=["073"])
    times["fixture_checked"] = commands[-1]["ended"]
    report["fixture"] = "passed"
    for name, digest in report["candidate"].items():
        path = temp / name if name == "plan.json" else project / name
        require(sha(path.read_bytes()) == digest, "候选在运行期间发生变化")
    result = dict(schema="agent-result-v1", task=TASK, outcome="implemented",
                  changed_files=files, discovered_risks=[], suggested_graph_changes=[],
                  checks=[{"command": "python3 -B " + " ".join(UNIT), "result": "passed"}],
                  acceptance_evidence=[
                      dict(criterion="AC-101-01", result="passed",
                           reference="normal-query.jsonl, partial-query.jsonl, restart-query.jsonl, repeat-query.jsonl"),
                      dict(criterion="AC-101-02", result="passed",
                           reference="report.json: duplicate-check, mismatch-check")])
    save(out / "result.json", result)
    core("提交实现回报", "update", *args, "--status", "implemented", "--result", out / "result.json",
         "--expected-guard", packet["mutation_guards"]["task"])
    times["reported"] = commands[-1]["ended"]
    audit = core("读取审计就绪条件", "inspect", "--audit-readiness", TASK)
    times["next_action"] = commands[-1]["started"]
    node = core("检查待审状态", "inspect", "--node", TASK)
    valid = core("末次校验", "validate")
    report["core"].update(execution=node["execution"], verification=node["verification"],
                          audit_ready=audit["ready"], blockers=audit["blockers"],
                          graph_version=valid["graph_version"], valid=valid["valid"])
    require(valid["valid"] and node["execution"] == "implemented"
            and node["verification"] == "pending" and audit["target"] == TASK,
            "未进入预期的待审状态")
    if existing:
        require(sha(prior.read_bytes()) == report["existing_sha256"], "既有文件发生变化")
        blockers = audit["blockers"]
        require(audit["ready"] is False and
                "Baseline is incomplete, not current" in blockers and
                "No impact records cover the audited change scope" in blockers and
                any(b.startswith("Scope drift ") and b.endswith(" is unresolved") for b in blockers),
                "既有项目应保留影响覆盖、基线和范围偏移阻塞")
    else:
        require(audit["ready"] is True and not audit["blockers"], "空项目尚未达到送审条件")
    times["pending_confirmed"] = commands[-1]["ended"]
    times["elapsed_to_pending_s"] = round(monotonic() - start, 6)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--core", type=Path, required=True, help="含固定提交的本体 Git 副本")
    parser.add_argument("--out", type=Path, required=True, help="新的证据目录")
    parser.add_argument("--existing", action="store_true", help="验证既有项目的审计阻塞")
    parser.add_argument("--keep-project", action="store_true", help="在证据目录保留临时环境，供只读检查")
    args = parser.parse_args()
    out = args.out.resolve()
    out.mkdir(mode=0o700)
    report = {
        "candidate": {name: sha((ROOT / name).read_bytes())
                      for name in ("retry.py", "plan.json", "test_retry.py")},
        "runner_sha256": sha(Path(__file__).read_bytes()),
        "environment": {"python": platform.python_version(), "os": platform.system(),
                        "arch": platform.machine(), "private": PRIVATE,
                        "PYRAMID_USAGE": "off", "PYTHONDONTWRITEBYTECODE": "1"},
        "mode": "仅 Core CLI 脚本回放，复用固定实现，不含编写时间",
        "budget": {"seat_limit": 3, "script_actors": 1, "native_workers": 0,
                   "model_route": None, "native_participants": None},
        "times": {"independent_accepted": None},
        "unmeasured": ["原生人员和交接等待", "实际催办和返工", "模型用量和费用", "到独立验收的耗时"],
        "skipped": ["原生 Worker", "独立审计", "关闭意图"],
        "commands": [], "fixture": "not-run", "status": "incomplete",
    }
    try:
        if args.keep_project:
            (out / "sandbox").mkdir(mode=0o700)
            directory = nullcontext(out / "sandbox")
        else:
            directory = tempfile.TemporaryDirectory(dir=out, prefix=".run-")
        with directory as tmp:
            replay(args.core.resolve(), out, Path(tmp), report, args.existing)
        report["status"] = "implemented_audit_blocked" if args.existing else "implemented_pending_audit"
    except RuntimeError as error:
        report["failure"] = str(error)
        raise
    finally:
        save(out / "report.json", report)
    print(json.dumps({"status": report["status"], "fixture": report["fixture"]}))


if __name__ == "__main__":
    main()
