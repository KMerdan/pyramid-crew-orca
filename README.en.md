# ![Pyramid Crew for Orca](docs/readme/cover.en.svg)

[日本語](README.md) · [简体中文](README.zh-CN.md) · **English** · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · Bot 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crew helps an Orca team work through a [Pyramid Task](https://github.com/KMerdan/pyramid-task) plan.** It has a sidebar that shows and starts a team, and a coordinator bot that proposes who does what. You can use either one alone.

[Sidebar](#sidebar) · [Access](#access) · [Import the bot](#import-the-bot) · [First prompt](#first-prompt) · [Architecture](#system-architecture) · [Compatibility](#compatibility-and-upgrades)

## Sidebar

![Left, a team at work and its next step. Right, a proposed team to review before the start. Sample data.](https://raw.githubusercontent.com/KMerdan/pyramid-crew-orca/main/marketplace/board-en.png)

- **The team:** who is doing what in the current workspace, which questions wait for an answer and how far the plan is.
- **The next step:** one step, and whose turn it is.
- **A proposed team:** seats and instructions for tasks that are ready. Read them, then start.

**Where to open it** · Add [Pyramid Crew on Orca](https://orca.dev/plugins/kmerdan/pyramid-crew-orca), review its access and enable it. Choose **Pyramid Crew** in Orca’s right sidebar. The sidebar is part of plugin version 0.4.0 and later. Version 0.3.0 has only the `.crew.json` editor, so check the version before you add it.

**What you need** · Orca desktop 1.4.328 or later, a Git worktree on this machine, Pyramid Task 5.4, Python 3.10 or later and an existing plan.

### What a start does

1. Before the start you can read the tasks, the seats and the full instructions for the coordinator. Only the start ID inside them is filled in later.
2. The start opens one coordinator chat. That chat claims the tasks and brings in the other members. The plugin itself does neither. The team changes files in this workspace and updates the plan. Starting also confirms that this is the original project folder and not a copy.
3. Publishing, merging, changing models and closing the plan stay your decisions. The coordinator is instructed to ask you first.

The team’s work counts against your agent plan.

### What the words mean, and the limits

- **Reported is not verified.** A member said that it is done. Only work that passed its Pyramid Task check is verified.
- **Unknown means it could not be read.** It is never filled with a guess or a zero.
- Orca can open the workspace of a chat, not the chat itself. Use the chat name shown to find it.
- Remote workspaces are not supported.
- A team that was not started here and has no member in this workspace is not shown. If nothing tells which workspace it belongs to, it is only counted.

[How to use it, and what to check when something is missing](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/sidebar.md#english) · The [`.crew.json` editor](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) works as before.

### Access

The plugin is a trusted worker (`trusted-worker`). It runs outside Orca’s sandbox **with your account’s access**, the same as any program you start. It runs the Orca command to read teams and start the coordinator, and Python to read the plan. The permissions below do not limit those two.

| Permission | Reason |
| --- | --- |
| `workspace:read` | Know which workspace is open and where it is |
| `workspace:write` | Bring a member’s workspace or terminal to the front. It also allows renaming and more, which the plugin does not use |
| `agent:read` | Refresh when an agent’s status changes |
| `agent:launch` | Start one coordinator after you confirm |
| `storage:own` | Keep the display language and a record of starts, which prevents a double start |
| `settings:own` | Read where you keep Pyramid Task and Python |

The plugin writes nothing to your project. It reads unanswered questions to show them, but never marks them as received and never replies. It reads no other messages.

## Import the bot

| I want to… | Start with |
| --- | --- |
| Use Crew in Orca | [Published bot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) and the [Pyramid Task](https://github.com/KMerdan/pyramid-task) installation your project already uses |
| Try it offline | [Published ZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest) with Task 5.3.0 |
| Preview handoffs on Task 5.4 | [Source preview](#try-the-source-preview) `0.3.0-preview` and a separate trusted Task 5.4 installation |

The bot coordinates a small development team. It picks the next change you can demonstrate and proposes who builds and who checks it.

1. Copy the [bot link](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da). In Orca, paste it into **Bots → + → From a link…**.
2. Check the Pyramid Crew Soul and one skill containing eight Markdown files. Choose **Create bot…** and an agent available on this machine.
3. In a new chat, identify the workspace and the Task runtime to use.

The link copies the bot’s persona and instructions. Supply Task and any helper tools separately. Crew uses Orca’s built-in Runs and Workers. No additional team plugin is required.

## First prompt

```text
Inspect this workspace read-only. Can we retry a CSV import after row 50
without duplicating records? Propose a team of up to three including you.
Explain how we'll test the combined result. Do not create an Item,
claim work or start Workers yet.
```

Look for current owners, missing evidence and tasks that can run independently. A single owner may be enough.

## System architecture

![The Orca coordinator consults Task and the Run, delegates isolated work and brings an integrated build to a fresh reviewer.](docs/readme/architecture.en.svg)

The default cap is three active participants, including the coordinator. When a builder finishes, a fresh reviewer takes the free seat and tests the combined result. Example: interrupt a 100-row import after row 50, retry it and check every ID exactly once. [Replay the example](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01).

## Try the source preview

Use Python 3.10+, Git and a system with `fcntl.flock`. These commands run a temporary project without importing a bot or starting a Worker.

```sh
git clone https://github.com/KMerdan/pyramid-crew-orca.git
git clone https://github.com/KMerdan/pyramid-task.git
cd pyramid-crew-orca
python3 -B prepare.py --runtime ../pyramid-task/plugins/pyramid-task
```

Look for `RESEARCH-101` as the one ready task. In the extracted release ZIP, use `python3 prepare.py` to check the bundled version. For a source bot, set up a separate test bot with [SOUL.md](bot/SOUL.md) and the [skill directory](bot/skills/pyramid-crew/).

To read an existing project, use `crew_check.py`. It is read-only and only gives advice. The [CLI guide](CLI.md#portable-tools) explains the steps and the result.

## Compatibility and upgrades

The bot and helper tools are version `0.3.0-preview`. The sidebar has its own version number. For the published ZIP, follow the guide inside it. Its bundled Task 5.3.0 skips the comparison with an Orca Run.

Imported bots do not update themselves. Settle active work, compare the Soul and skill changes and keep your local settings.

[CLI and compatibility matrix](CLI.md) · [Staffing](bot/skills/pyramid-crew/references/planning.md) · [Orca operations](bot/skills/pyramid-crew/references/orca.md) · [Verification](bot/skills/pyramid-crew/references/verification.md) · [Recovery](bot/skills/pyramid-crew/references/recovery.md) · [Maintainer guide](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

Crew uses Apache-2.0. The portable kit includes Task 5.3.0 under its original MIT license.
