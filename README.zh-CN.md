# ![Pyramid Crew for Orca](docs/readme/cover.zh-CN.svg)

[日本語](README.md) · **简体中文** · [English](README.en.md) · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crew 是 Orca 里的团队协调 Bot。** 它选出下一项能演示的改进，建议谁实现、谁验收。分工完成后，由独立复核者在同一个集成版本上走一遍真实使用流程。

[导入 Bot](#导入-bot) · [第一条指令](#第一条指令) · [系统架构](#系统架构) · [试用 5.4](#试用源码版) · [兼容性](#兼容性与升级)

**只读编辑器**　[Orca 市场中的 Pyramid Crew](https://orca.dev/plugins/kmerdan/pyramid-crew-orca)（`kmerdan.pyramid-crew-view`，v0.3.0）需要 Orca 桌面版 1.4.328 或更高版本。按[操作指南](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)生成 `.crew.json`，在原工作树中打开即可查看负责人、验证结果和下一步交接。Bot 需单独导入。

## 导入 Bot

| 目的 | 选择 |
| --- | --- |
| 直接在 Orca 里用 | [已发布的 Bot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) 和项目原用的 [Pyramid Task](https://github.com/KMerdan/pyramid-task) |
| 离线试用 | [已发布的 ZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest)，内含 Task 5.3.0 |
| 预览 Task 5.4 的交接建议 | [源码版](#试用源码版) `0.3.0-preview`，另选受信的 Task 5.4 |

1. 复制 [Bot 分享链接](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da)，粘贴到 Orca 的 **Bots → + → From a link…**。
2. 核对 Pyramid Crew 的 Soul 和一个包含 8 份 Markdown 文件的技能。点击 **Create bot…**，选本机可用的 Agent。
3. 在新聊天里指定工作区和使用的 Task 运行时。

链接只复制 Bot 的人格和操作说明。Task 及辅助工具需单独准备。Crew 使用 Orca 自带的 Run 和 Worker，无需额外团队插件。

## 第一条指令

```text
请只读检查这个工作区。
我想确认 CSV 在第 50 行中断后重试，会不会产生重复记录。
包括你在内最多三人，请先给出分工和最终验收方法。
先不建 Item、不认领任务、不启动 Worker。
```

先看谁正在做什么、还缺哪些证据、哪些任务可以并行。一个人就能完成的工作可以交给同一人继续做。

## 系统架构

![协调者根据 Task 和 Orca Run 安排实现与独立复核。](docs/readme/architecture.zh-CN.svg)

| 记录 | 回答的问题 |
| --- | --- |
| **Orca Item** | 向委托人承诺交付什么？ |
| **Orca Run** | 这轮谁负责，谁交了报告，谁在等答复？ |
| **Pyramid Task** | 目标和规则是什么？哪些任务完成了验收？ |

### 从分工到验收

1. **决定分工。** 默认同时最多三人，含协调者。只有 Task 允许并行且工作环境可以隔离时，才把保存逻辑与重试界面交给不同的人。
2. **收齐结果。** 协调者答疑，核对报告和实际改动。实现结束后，可以腾出一个名额给独立复核者。
3. **验证集成版本。** 第 50 行中断，再重试全部 100 行，逐 ID 确认只写入一次。记录不全就补测，出现重复才修对应逻辑。[运行重试样例](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01)

## 试用源码版

需要 Python 3.10+、Git 和支持 `fcntl.flock` 的环境。下列命令会在临时项目里跑示例，不会导入 Bot 或启动 Worker。

```sh
git clone https://github.com/KMerdan/pyramid-crew-orca.git
git clone https://github.com/KMerdan/pyramid-task.git
cd pyramid-crew-orca
python3 -B prepare.py --runtime ../pyramid-task/plugins/pyramid-task
```

看到 `RESEARCH-101` 已就绪就表示示例运行成功。解压发布版 ZIP 后，直接运行 `python3 prepare.py` 即可检查内置版。要试用源码版 Bot，请把 [SOUL.md](bot/SOUL.md) 和[技能目录](bot/skills/pyramid-crew/)放进专用的测试 Bot。

### 只读检查现有项目

把 `PROJECT` 设为原项目的绝对路径，`RUNTIME` 设为该项目获准使用的 Task 运行时目录。运行时须位于项目之外，已有版本固定设置优先。

```sh
python3 -B crew_check.py --project "$PROJECT" --runtime "$RUNTIME" --json
```

`crew_check.py` 只给建议。看到 `requires_original_root=true`，请先和原协调者核对项目。遇到 `resolve_hold` 就暂停交接。带 `--run` 时，`not_read` 表示还没读到 Run，有没有待答问题也未知。

### 查看下一步由谁接手

源码预览版提供可选的[只读协作视图](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)。协调者提供摘要，视图分开展示成员回报和验收结论。答疑和交接仍在原会话完成。分享链接和 ZIP 均不包含此视图。

## 兼容性与升级

以下行为适用于本仓库的 `0.3.0-preview`。使用已发布的便携版时，请以 ZIP 内的说明为准。

- 内置 Task 5.3.0 会跳过 Run 联查。联查需要支持身份比较的运行时以及原项目留存、经授权的 `--prior` 记录。副本自比无法证明归属。
- 无法使用共享锁时预览会停止。请留在原会话核对正在执行的工作，保留锁文件。
- 已导入的 Bot 不自动升级。先处理好现有工作，再核对 Soul 和技能的变动，保留本机配置。

[CLI 和版本对照](CLI.md) · [分工](bot/skills/pyramid-crew/references/planning.md) · [Orca 操作](bot/skills/pyramid-crew/references/orca.md) · [验收](bot/skills/pyramid-crew/references/verification.md) · [恢复](bot/skills/pyramid-crew/references/recovery.md) · [开发指南](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

Crew 使用 Apache-2.0，便携包内的 Task 5.3.0 保留 MIT 许可。
