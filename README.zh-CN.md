# ![Pyramid Crew for Orca](docs/readme/cover.zh-CN.svg)

[日本語](README.md) · **简体中文** · [English](README.en.md) · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · Bot 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crew 帮助 Orca 里的团队推进 [Pyramid Task](https://github.com/KMerdan/pyramid-task) 计划。** 它包含两部分：用来查看和启动团队的侧边栏，以及提出分工建议的协调 Bot。两者可以单独使用。

[侧边栏](#侧边栏) · [访问权限](#访问权限) · [导入 Bot](#导入-bot) · [第一条指令](#第一条指令) · [系统架构](#系统架构) · [兼容性](#兼容性与升级)

## 侧边栏

![左侧是正在工作的团队和下一步，右侧是启动前供你确认的团队方案。示例数据，日文界面。](https://raw.githubusercontent.com/KMerdan/pyramid-crew-orca/main/marketplace/board-ja.png)

- **团队：** 当前工作区里谁在做什么，哪些问题在等答复，计划进展到哪里。
- **下一步：** 只给出一件事，并说明轮到谁。
- **团队方案：** 针对可以开始的任务，给出分工和指令。看过之后再启动。

**在哪里打开**　添加 [Orca 市场中的 Pyramid Crew](https://orca.dev/plugins/kmerdan/pyramid-crew-orca)，核对访问权限后启用，再在 Orca 右侧边栏选择 **Pyramid Crew**。侧边栏从插件 0.4.0 版开始提供，0.3.0 版只有 `.crew.json` 编辑器，添加前请先看版本。界面语言为日文和英文。

**使用条件**　Orca 桌面版 1.4.328 或更高版本、本机上的 Git 工作树、Pyramid Task 5.4、Python 3.10 或更高版本，以及一份已有的计划。

### 启动团队时会发生什么

1. 启动前，你可以看到任务、分工，以及发给协调者的完整指令。启动时只会填入其中的启动 ID。
2. 启动后会打开一个协调者聊天。认领任务、召集其他成员都由它完成，插件本身不做这些事。团队会修改此工作区中的文件，并更新计划。启动也表示你确认这里是原始项目，而不是副本。
3. 发布、合并、更换模型和结束计划，仍由你决定。指令要求协调者先征求你的同意。

团队的工作会占用你的 Agent 套餐额度。

### 用词含义和限制

- **“已报告”不等于“已验证”。** 它只表示成员说自己做完了。通过 Pyramid Task 的检查后，才算已验证。
- **“未知”表示没能读到。** 插件不会用猜测或 0 来填补。
- Orca 只能打开聊天所在的工作区，不能直接打开聊天。请按显示的聊天名称查找。
- 不支持远程工作区。
- 不是从这里启动、在此工作区也没有成员的团队不会显示。如果无法判断它属于哪个工作区，就只计入数量。

[使用方法和排查步骤](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md#简体中文) · [`.crew.json` 编辑器](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md)的用法不变。

### 访问权限

插件是受信任的 Worker（`trusted-worker`）。它在 Orca 沙盒之外运行，**拥有与你的账户相同的访问权限**。它用 Orca 命令查看团队、启动协调者，用 Python 读取计划。下面的权限不限制这两项操作。

| 权限 | 用途 |
| --- | --- |
| `workspace:read` | 了解当前打开的工作区及其位置 |
| `workspace:write` | 把成员的工作区或终端切到前面。该权限还包括重命名等操作，插件不会使用 |
| `agent:read` | Agent 状态变化时刷新显示 |
| `agent:launch` | 在你确认后启动一个协调者 |
| `storage:own` | 保存显示语言和启动记录，避免重复启动 |
| `settings:own` | 读取 Pyramid Task 和 Python 的位置设置 |

插件不会向项目写入任何内容。它会读取未答复的问题用于显示，但不会标记为已接收，也不会回复。其他消息一概不读。

## 导入 Bot

| 目的 | 选择 |
| --- | --- |
| 直接在 Orca 里用 | [已发布的 Bot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) 和项目原用的 [Pyramid Task](https://github.com/KMerdan/pyramid-task) |
| 离线试用 | [已发布的 ZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest)，内含 Task 5.3.0 |
| 预览 Task 5.4 的交接建议 | [源码版](#试用源码版) `0.3.0-preview`，另选受信的 Task 5.4 |

Bot 负责协调一个小型开发团队。它选出下一项能演示的改进，建议谁实现、谁验收。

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

默认同时最多三人，含协调者。实现结束后，空出的名额交给独立复核者，由其验证合并后的结果。例如：100 行的导入在第 50 行中断后重试，再逐 ID 确认只写入一次。[运行重试样例](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01)

## 试用源码版

需要 Python 3.10+、Git 和支持 `fcntl.flock` 的环境。下列命令会在临时项目里跑示例，不会导入 Bot 或启动 Worker。

```sh
git clone https://github.com/KMerdan/pyramid-crew-orca.git
git clone https://github.com/KMerdan/pyramid-task.git
cd pyramid-crew-orca
python3 -B prepare.py --runtime ../pyramid-task/plugins/pyramid-task
```

看到 `RESEARCH-101` 已就绪就表示示例运行成功。解压发布版 ZIP 后，直接运行 `python3 prepare.py` 即可检查内置版。要试用源码版 Bot，请把 [SOUL.md](bot/SOUL.md) 和[技能目录](bot/skills/pyramid-crew/)放进专用的测试 Bot。

要查看现有项目，可以使用 `crew_check.py`。它只读取项目，只给出建议。步骤和结果说明见 [CLI 指南](CLI.md#portable-tools)。

## 兼容性与升级

Bot 和辅助工具的版本是 `0.3.0-preview`，侧边栏使用单独的版本号。使用已发布的 ZIP 时，请以其中的说明为准。内置的 Task 5.3.0 会跳过与 Orca Run 的比对。

已导入的 Bot 不会自动升级。先处理好现有工作，再核对 Soul 和技能的变动，保留本机配置。

[CLI 和版本对照](CLI.md) · [分工](bot/skills/pyramid-crew/references/planning.md) · [Orca 操作](bot/skills/pyramid-crew/references/orca.md) · [验收](bot/skills/pyramid-crew/references/verification.md) · [恢复](bot/skills/pyramid-crew/references/recovery.md) · [开发指南](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

Crew 使用 Apache-2.0，便携包内的 Task 5.3.0 保留 MIT 许可。
