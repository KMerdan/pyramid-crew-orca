# Pyramid Crew for Orca

[**Import Pyramid Crew in Orca**](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) · [Portable kit](https://github.com/KMerdan/pyramid-crew-orca/releases/latest) · [Pyramid Task](https://github.com/KMerdan/pyramid-task)

Pyramid Crew helps you decide what to build next, assigns work that can safely run in parallel and checks the result against a real user journey. One coordinator owns the Pyramid project. Orca runs the workers. The default budget is **three people including the coordinator**.

**0.1.0** · Pyramid Task 5.3.0 · Orca 1.4.323 · Optional Ensemble 0.5.37

## 在另一台机器上开始

1. 复制上方 **Import Pyramid Crew in Orca** 的链接。在 Orca 选择 **Bots → + → From a link…**，粘贴链接，确认能看到 Pyramid Crew、Soul 和一个包含四个文件的技能。选择 **Create bot…** 和这台机器上可用的 Agent。
2. 指定真正的项目工作区。沿用项目锁定的 Pyramid Task 版本。若机器还没有插件，可下载上方便携包，解压后用 Python 3.10+ 运行 `python3 prepare.py`。它会在临时目录验证运行时，并打印一段带有本机路径的开场消息。
3. 打开一个新聊天，先试一次只读检查。确认项目、主机和证据后再开始写代码。

> 只读检查〈工作区〉。用户目前能完成什么？下一项可以实际演示的改进是什么？列出已有证据、缺口和建议分工。先不要认领任务或启动 Worker。

链接只复制人格和工作方法。它不会安装 Pyramid、Ensemble、模型服务或团队预设，也不会迁移记忆、账号或正在执行的工作。持有分享链接的人均可复制模板。请把仓库权限和分享链接分开管理。

## Choose the right crew

| Situation | Who works | What comes back |
| --- | --- | --- |
| Plan a small, usable outcome | Architect and skeptical verifier, optionally Ensemble Team | One user scenario, a failing example, boundaries and the evidence needed to accept it |
| Build independent changes | Coordinator retains one task and supervises isolated Orca workers | Scoped patches, observed checks and a result for each claim |
| Investigate a failure | Reproducer, then one tracer if needed, optionally Swarm | First divergent value and a test that distinguishes likely causes |
| Verify delivery | Fresh behavior and integration reviewers, optionally Delegation | Independent evidence on the same integrated candidate and any remaining gaps |

Start with the earliest unverified outcome. For a retry bug, demonstrate that retrying after a partial failure creates one result while a distinct request still works. Splitting UI and storage work is appropriate only when the retry contract and Pyramid's current parallel group allow it. Rejoin the pieces and exercise the whole path. Missing proof calls for collecting evidence. Duplicate rows call for a repair.

**Pyramid owns state and acceptance.** Keep one authoritative root. Only the coordinator claims, integrates, updates and submits audits. The Pyramid roles Plan, Execute, Check and Advise are model choices for stages. They do not require four standing workers. Preserve the intent's routing and inspect automatic Check results before requesting another review. See [planning](bot/skills/pyramid-crew/references/planning.md), [dispatch](bot/skills/pyramid-crew/references/dispatch.md) and [verification](bot/skills/pyramid-crew/references/verification.md).

## First run and optional presets

Paste the import link above into **Bots → + → From a link…**. Create the bot with an installed agent. In a new chat, name the workspace and say “Inspect this project read-only. Show the next user-visible change, its evidence gaps and who should work on it. Do not claim work or launch workers.”

Use a trusted compatible Pyramid Task installation. For the [offline kit](https://github.com/KMerdan/pyramid-crew-orca/releases/latest), extract **Pyramid-Crew.zip** outside the project and run the first command below from that folder. On Windows use `py -3` for Python. For a source checkout add `--runtime /path/to/plugins/pyramid-task`. Routed work requires the selected model host and its own authorization on that machine.

```sh
python3 prepare.py
# Only if you want the three Ensemble presets in this project
python3 prepare.py --teams "/path/to/project" --agent codex
```

The second command writes missing presets to `.agents/teams/`. Choose an agent ID installed on this host. Existing customizations are preserved. These [optional presets](teams/) are for separate [Ensemble](https://github.com/DueGin/orca-ensemble) sessions. The lead plus both members fill the default budget. Use native workers when the bot needs to supervise directly. Treat shared checkouts as writable and isolate testing. The link includes role briefs. The kit includes installable JSON.

## Upgrade or maintain

Orca copies are snapshots. **Update link** refreshes future imports. Existing copies stay unchanged and reimporting creates another bot. For an existing bot, wait for active work to settle, compare [bot/](bot/) with the version you installed, and merge reviewed changes to `SOUL.md` and `skills/pyramid-crew/` only. Preserve local edits, memory, connections, project presets and runtime pins. Start a new chat and repeat the read-only check.

For a new release, run the [compatibility and publishing checks](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md) from a source checkout of the [repository](https://github.com/KMerdan/pyramid-crew-orca). The kit pins the upstream runtime by commit. No live bot home or project history is packaged.

## License

Pyramid Crew is licensed under the [Apache License, Version 2.0](LICENSE). The offline kit includes Pyramid Task [v5.3.0](https://github.com/KMerdan/pyramid-task/tree/v5.3.0), which retains its original MIT license in `pyramid-task/LICENSE`.
