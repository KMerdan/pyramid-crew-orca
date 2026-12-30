# Pyramid Crew for Orca

[**Published Orca copy**](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) · [Published kit](https://github.com/KMerdan/pyramid-crew-orca/releases/latest) · [Pyramid Task](https://github.com/KMerdan/pyramid-task)

**0.3.0-preview** · Orca 1.4.323 · Portable Pyramid Task 5.3.0

This preview runs in the coordinating Orca chat using built-in supervision. The links above point to the published version. To try this source version, use the local [bot files](bot/) in a dedicated test bot. Leave active work with its original coordinator.

Pyramid Crew chooses a team for the next observable change, checks the work on one integrated candidate and keeps interrupted work recoverable. One Orca Item tracks the owner's commitment. A Run tracks the current assignments. Pyramid Task owns the intent, rules, implementation state and acceptance.

## 无需第三方团队插件

- 用下一段可以实际演示的用户操作来确定这一轮要完成什么。让同一个 Orca 协调聊天承担交接责任。把当前目标交给一个负责人，指定完成后谁来验收、谁处理异常。
- 只有 Core 允许并行、工作区确实隔离且能减少等待时，才拆给多个执行者。保留一个任务给协调者。审查者使用独立上下文，复核同一个集成版本。
- 成员汇报后，先处理问题，再看报告、实际变更和 Core 状态。缺证就补证，发现缺陷就修受影响部分。各任务分别通过以后，还要独立检查联合场景。只使用 Orca 内置的 Run 和 Worker 即可完成这些步骤。

试用提示

> 用 Pyramid Crew 推进下一项可演示的改进。总计最多三人。你负责每轮交接，先确认已有执行者和待验证的实现。遇到缺证优先复用已有结果，缺陷只修受影响部分。告诉我现在谁在做什么，什么条件会触发下一步。

## 安装已发布版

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

The default cap is **three concurrent participants including the bot**. A bot that delegates coordination leaves one seat for the project coordinator and one for a specialist. Both supervised builders and reviewers count. A fresh review can reuse a seat once its builder has finished. The four role pairs are reusable briefs. No team plugin, model picker, dashboard or background service is required. See [Core discovery](bot/skills/pyramid-crew/references/core.md), [staffing](bot/skills/pyramid-crew/references/planning.md), [Orca operations](bot/skills/pyramid-crew/references/orca.md), [dispatch](bot/skills/pyramid-crew/references/dispatch.md), [verification](bot/skills/pyramid-crew/references/verification.md), [recovery](bot/skills/pyramid-crew/references/recovery.md) and [feedback](bot/skills/pyramid-crew/references/feedback.md).

## Portable tools

Extract **Pyramid-Crew.zip** outside the project. Use Python 3.10+. In a source checkout add `--runtime /path/to/plugins/pyramid-task` to either script. Choose the project’s trusted runtime outside its workspace. Guarded preview requires POSIX shared locks via `fcntl.flock`. On native Windows and hosts without this capability, `crew_check.py` stops. Do not fall back to unlocked Core queries. A successful `prepare.py` example only checks the bundled runtime. Use the original private directory for a Core `models pin` binding. Its `pinned.py` checks the project and content.

```sh
# Run the included example in a temporary directory.
python3 prepare.py

# Read an existing project without creating an Item or starting any workers.
python3 -B crew_check.py --project "/path/to/project" --budget 3 --capacity 3 --occupied 0 --isolated-writers 2 --json

# Check continuity on a trusted 5.4 host. Authorize the saved observation and its recorded root.
python3 -B crew_check.py --project "$PROJECT" --runtime "$RUNTIME" --prior "$PRIOR" --json

# Check one authorized Run with the original identity-capable runtime and prior observation.
python3 -B crew_check.py --project "$PROJECT" --runtime "$RUNTIME" --prior "$PRIOR" --run "$RUN" --watch "$TASK" --json

# After reconciling reports, check the saved members and their original joint gate.
python3 -B crew_check.py --project "$PROJECT" --batch "$NODE_A" --batch "$NODE_B" --join "$GATE" --json
```

The Bot coordinates and dispatches in the original chat using the [native wake loop](bot/skills/pyramid-crew/references/orca.md#wake-loop). The optional helper only recommends a [handoff](schemas/handoff.schema.json). It cannot claim, dispatch, consume mail, submit evidence or authorize completion. It does not poll or reconstruct ownership from a task title.

- **Run access.** Only request `--run` in the original chat for an authorized local Run. Crew needs a published head and a successful Core comparison against the authorized original `--prior FILE`. An identity-capable reader rejects missing or mismatched prior observations. An explicit prior that the reader cannot compare also stops the preview. Keep the project binding.
- **Skipped Run.** The bundled 5.3.0 reader lacks identity comparison. With `--run` it skips Orca at both the original root and any copy. Unpublished state also prevents a Run read. When local facts are available, `run_observation=not_read` leaves tasks and questions unknown. The original coordinator must check them in the original chat. The handoff stays `resolve_hold` with empty targets and zero worker ceiling. Any `first_group` is a local Core observation only. Omit `--run` for ordinary project progress.
- **Observed Run.** Crew releases the project lock before using the trusted absolute `ORCA_CLI_COMMAND` to read Tasks and pending questions. It reacquires the lock and repeats Core checks. A changed binding, changed context or failed Orca read discards the whole result. `run_observation=observed` includes successful reads with no tasks. Without `--run` the field is absent. Use `--watch` to select outstanding Tasks, or omit it for all Tasks. Reconcile reports before dropping a Task. Check the latest Dispatch, candidate, authorization and liveness in the owning chat before acting.
- **Core.** Use `--batch` once per previous member, even after it disappears from the frontier, and `--join` only for its saved gate. Reconcile existing Check receipts before any new review. Core counts pending audit gates separately from implemented tasks awaiting verification. If the original batch is unknown, recover the binding before launching replacements. Check proof freshness, resolve prerequisites, run the joint scenario and independently audit it. A prior defect may remain in history after a repair.
- **Capacity.** Supply host capacity, approved budget and occupied seats outside this group. Count isolated worktrees including the retained writer. Default to zero verified worktrees. The worker ceiling applies to additional graph builders. Use a separate budget check before adding reviewers.

### Reading the preview

Use the [preview schema](schemas/preview.schema.json) shipped with this helper. Older strict schemas reject the new `run_observation` field on Run previews. Update the helper and schema together. Without `--run` the previous output format is preserved. Output is advisory. A nonzero exit means the binding or read could not be confirmed. Do not use previous results as current.

- `project_runtime_version` is the manifest’s creation or upgrade version. `runtime_version` is the selected plugin. For V3 projects created with Core 3.0.0 through 5.2.0, the selected 5.3.0 or 5.4.0 reader must validate the data and return consistent status, continuation and readiness views. Active claims on projects created by 3.0.0 or 3.1.0 can lack `active_handoff_id`, even after a newer Core claims a task. If continuation fails, preview stops. Preserve the claim with its original coordinator. You may explicitly read an unpinned 5.3 project with compatible 5.4. The kit does not run older CLIs. Never bypass a pin. This tool cannot discover a private pin known only to the host.
- Core 3.0.0 through 3.2.0 could create V3 projects without `head.json`. Only for those projects, keep the original lock and use Core’s validated context when neither state nor events contain context bindings. For these unpublished states (`head_present=false`) Crew reports local facts only. The handoff stays `resolve_hold` with no targets and zero worker ceiling. A successful validate or continuous identity cannot exclude an old state or unrelated events. Never claim, dispatch, review or close from this view. Crew skips Run reads and leaves reconciliation to the owner. Other missing or replaced metadata stops the read. `history_observation` stays unknown without identity support. A valid head may coexist with `history-missing` and is checked independently.
- `location_ref` is a local label for the checkout, project and intent. It grants no permission. `verified_live` with `not_compared` describes this root alone. With `not_compared`, `handoff.requires_original_root=true`. Verify the original root with its coordinator first. A plain copy can look identical. Treat the action name, targets, first group, worker ceiling and readiness as local observations only. Block transfers on known copies, conflicts or unconfirmed continuity. Only reuse prior work after Core confirms continuity with the authorized original `inspect --identity` JSON, the intent matches and the owner reconciles active claims. Never publish identity records or use their paths as new permissions.
- `awaiting_verification` lists implementations separately from `pending_gates`. The legacy count `unaudited_implementations` includes implemented gates. Read each node’s `audit_readiness` for blockers, including repeated reasons. Only Core can accept evidence. Missing entries are unknown. Worktree or candidate changes require new reads even at the same graph version.
- Review actual rule text, scope and proof with the owner before execution. The CLI omits private text, paths, model names and guards. `resolve_hold` calls for checking the reported limitation. Model roles come from Core packets. Reconcile routed checks and recipient authorization before dispatch.

During each Core read phase the helper holds the existing project lock in shared mode and runs trusted Python reads with bytecode and usage disabled. It rejects unexpected writes and subprocesses, except Git identity reads. This precaution requires a trusted Python, Git and Core installation. It cannot isolate hostile code. A missing lock, busy writer, inaccessible project, changed binding, pending recovery or incomplete required contract stops the preview. Never run bare validate or ordinary inspect to work around a refusal. The owner can separately use the bound Core to resolve interrupted reselection via validate or a storage switch via storage recovery.

## Measure improvement

Compare similar accepted user journeys under the same proof requirements. Measure elapsed time to acceptance, time from a report to the next assignment or explicit blocker, and repeated work per accepted journey. Track regressions, reopened findings and missed required checks alongside time. Keep unresolved outcomes visible. Count only attributable usage. A smaller sample or missing observations cannot establish a gain.

## Optional export for existing Ensemble users

`prepare.py --teams` writes missing files in the chosen project's `.agents/teams/`. Use agent IDs installed on the destination. Repeat `--preset` to select several, or omit it to install [all four](teams/). Repeat `--role-agent ROLE=AGENT` for the lead or a named member. It preserves existing choices. Model routes remain subject to the active Pyramid policy. Use disposable snapshots for tests with side effects.

## Compatibility and upgrades

The portable runtime remains pinned to [v5.3.0](https://github.com/KMerdan/pyramid-task/tree/v5.3.0). Select other trusted installations explicitly. The helper reads Core help and validates each response. It never enables an optional command from a version number alone.

| Reviewed Core | Read-only behavior |
| --- | --- |
| 5.3.0 `db2844c0` | Original multi-query intake. Identity and rules are unsupported. Confirm both separately. |
| 5.3.0 `e94b3474` | Adds identity and prior comparison. |
| 5.3.0 `99c77d3e` and `a0400720` | Coverage planning is advertised. Only the latter advertises collection and external snapshot. Crew keeps its own capacity-aware Core queries. |
| 5.4.0 `f2078d48` | Identity and reselection without rules. Hold handoff advice. Refuse a project containing rule data. |
| 5.4.0 `54710c40` | Identity, rule inspection and routed packets. Missing or changed mandatory sources stop intake. |

[Monitor](https://github.com/KMerdan/pyramid-monitor) supplies optional observations. Its [Orca sidebar](https://github.com/KMerdan/pyramid-monitor-orca) displays them. No service, collector, registration or background schedule starts on import.

For an existing copy, settle active work, compare the [bot source](bot/) with the version you installed and merge only reviewed changes to `SOUL.md` and `skills/pyramid-crew/`. Preserve local edits, credentials, memory, permissions, presets and runtime pins. Start a new chat. Reimporting creates another bot. See the [release checks](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md).

## License

Pyramid Crew is licensed under the [Apache License, Version 2.0](LICENSE). The portable runtime is the original Pyramid Task 5.3.0 with its MIT license in `pyramid-task/LICENSE`.
