# Pyramid Crew for Orca

[**Import Pyramid Crew in Orca**](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) · [Portable kit](https://github.com/KMerdan/pyramid-crew-orca/releases/latest) · [Pyramid Task](https://github.com/KMerdan/pyramid-task)

**0.2.0** · Orca 1.4.323 · Portable Pyramid Task 5.3.0 · Optional Ensemble 0.5.37

Pyramid Crew chooses a team for the next observable change, checks the work on one integrated candidate and keeps interrupted work recoverable. One Orca Item tracks the owner's commitment. A Run tracks the current assignments. Pyramid Task owns the intent, rules, implementation state and acceptance.

## 在另一台机器上开始

1. 复制上方链接，打开 Orca 的 **Bots → + → From a link…**。核对 Pyramid Crew、Soul 和一个包含 8 个文件的技能。选择 **Create bot…** 和这台机器可用的 Agent。
2. 在新聊天中指定主机、实际工作区和目标。沿用项目固定的 Pyramid Task 版本，或选择已验证的独立 Skill。没有安装时可解压便携包并运行 `python3 prepare.py`，获取带本机路径的提示。
3. 先确认当前项目、负责人、候选版本和下一步。确认后再安排实际执行。

> 只读检查〈工作区〉。用户现在能完成什么？下一步最小可演示的改进是什么？最多三人，包括你。说明每个人负责什么、为什么值得并行、最后如何验收。先不要建 Item、认领任务或启动 Worker。

导入链接只复制人格和协作说明。不会安装 Pyramid、Monitor、模型服务或 Ensemble 预设，也不会迁移账号、记忆或工作所有权。持有链接的人均可复制模板。已经导入的副本不会自动升级。

## Choose a crew for the work

| Situation | Crew and evidence |
| --- | --- |
| Contract or failure behavior unclear | **Plan · Team** brings an architect and a skeptical tester together to settle a public scenario and counterexample. |
| Independent work ready | **Build · Orca workers** keeps one task with the project coordinator and isolates every concurrent writer on the verified base. |
| Unexpected behavior | **Investigate · Swarm** lets a reproducer transfer one question and a snapshot to a tracer. No task ownership changes. |
| Implementation or Check pending | **Verify · Delegation** separates behavior from integration review. Preserve valid work, reconcile routed Check and test the combined journey. |
| Interrupted work or a different machine | **Recover** identifies the authoritative project, active dispatches and preserved changes before resuming. |
| An owner asks about cost or delays | **Retrospective · Delegation** uses authorized observations to propose one reversible change. Keep measured, estimated and unassigned usage distinct. |

A retry fix illustrates the handoff. Agree on what happens after an import stops at row 50. Split storage and UI work only if the live Core group and available worktrees permit it. Rejoin and retry the full 100 rows. Check every ID exactly once. Missing evidence calls for a verification run. Duplicates call for repair. A successful worker can report either finding.

The default cap is **three concurrent participants including the bot**. A bot that delegates coordination leaves one seat for the project coordinator and one for a specialist. A full Ensemble preset uses a lead and two members in a standalone session. Never add a fourth supervisor under a three-person limit. Native supervised workers remain available without Ensemble. See [Core discovery](bot/skills/pyramid-crew/references/core.md), [staffing](bot/skills/pyramid-crew/references/planning.md), [Orca operations](bot/skills/pyramid-crew/references/orca.md), [dispatch](bot/skills/pyramid-crew/references/dispatch.md), [verification](bot/skills/pyramid-crew/references/verification.md), [recovery](bot/skills/pyramid-crew/references/recovery.md) and [feedback](bot/skills/pyramid-crew/references/feedback.md).

## Portable tools

Extract **Pyramid-Crew.zip** outside the project. Use Python 3.10+ or `py -3` on Windows. In a source checkout add `--runtime /path/to/plugins/pyramid-task` to either script. Always choose a trusted runtime compatible with the project.

```sh
# Run the included example in a temporary directory.
python3 prepare.py

# Read an existing project without creating an Item or starting any workers.
python3 -B crew_check.py --project "/path/to/project" --budget 3 --capacity 3 --occupied 0 --isolated-writers 2 --json

# Optional. Add one Ensemble preset with a different agent for integration checks.
python3 prepare.py --teams "/path/to/project" --agent codex --preset verify --role-agent integration=claude
```

`crew_check.py` uses Core's read-only queries. Provide the actual host capacity and count other occupied seats separately. Count verified isolated writer workspaces including the retained one. The default is zero. The preview reports the first group, a worker ceiling, blockers and advertised options. It never launches Orca, takes a task or returns guards. Confirm ownership and obtain fresh state before acting. It cannot discover all live workers, authorize a copy or prove a gate passed.

`prepare.py --teams` writes missing files in the chosen project's `.agents/teams/`. Use agent IDs installed on the destination. Repeat `--preset` to select several, or omit it to install [all four](teams/). Repeat `--role-agent ROLE=AGENT` for the lead or a named member. It preserves existing choices. Model routes remain subject to the active Pyramid policy. Use disposable snapshots for tests with side effects.

## Compatibility and upgrades

A release number alone cannot identify Core features. The packaged runtime is pinned to [v5.3.0](https://github.com/KMerdan/pyramid-task/tree/v5.3.0). The [identity change](https://github.com/KMerdan/pyramid-task/pull/71) and [standalone development branch](https://github.com/KMerdan/pyramid-task/tree/dev/refactor-indepent-orca) have different capabilities. A coverage planning flag is separate from collection and current acceptance. Use the selected runtime's help and current contracts. Never downgrade a project to fit the kit.

[Monitor](https://github.com/KMerdan/pyramid-monitor) supplies optional observations. Its [Orca sidebar](https://github.com/KMerdan/pyramid-monitor-orca) displays them. No service, collector, registration or background schedule starts on import.

For an existing copy, settle active work, compare the [bot source](bot/) with the version you installed and merge only reviewed changes to `SOUL.md` and `skills/pyramid-crew/`. Preserve local edits, credentials, memory, permissions, presets and runtime pins. Start a new chat. Reimporting creates another bot. See the [release checks](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md).

## License

Pyramid Crew is licensed under the [Apache License, Version 2.0](LICENSE). The portable runtime is the original Pyramid Task 5.3.0 with its MIT license in `pyramid-task/LICENSE`.
