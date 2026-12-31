# ![Pyramid Crew for Orca](docs/readme/cover.en.svg)

[日本語](README.md) · [简体中文](README.zh-CN.md) · **English** · [![Crew compatibility](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml/badge.svg?branch=main)](https://github.com/KMerdan/pyramid-crew-orca/actions/workflows/compatibility.yml) · 0.3.0-preview · Orca 1.4.323 · [Apache-2.0](LICENSE)

**Pyramid Crew is an Orca bot that coordinates a small development team.** It picks the next change you can demonstrate, proposes who should build it and arranges an independent check of the combined result.

[Import the bot](#import-the-bot) · [First prompt](#first-prompt) · [Architecture](#system-architecture) · [Try 5.4](#try-the-source-preview) · [Compatibility](#compatibility-and-upgrades)

**Read-only editor** · [Pyramid Crew on Orca](https://orca.dev/plugins/kmerdan/pyramid-crew-orca) (`kmerdan.pyramid-crew-view`, v0.3.0) requires Orca desktop 1.4.328 or later. [Prepare a snapshot](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) and open the `.crew.json` file in its original worktree to see owners, verification and the next handoff. Import the bot separately.

## Import the bot

| I want to… | Start with |
| --- | --- |
| Use Crew in Orca | [Published bot](https://share.orca.dev/bots/share/4242b04b71314717a34e654cc781d7da) and the [Pyramid Task](https://github.com/KMerdan/pyramid-task) installation your project already uses |
| Try it offline | [Published ZIP](https://github.com/KMerdan/pyramid-crew-orca/releases/latest) with Task 5.3.0 |
| Preview handoffs on Task 5.4 | [Source preview](#try-the-source-preview) `0.3.0-preview` and a separate trusted Task 5.4 installation |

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

| Record | What it tells you |
| --- | --- |
| **Orca Item** | What the team promised to deliver |
| **Orca Run** | Current assignments, reports and questions waiting for answers |
| **Pyramid Task** | The goal, rules, task state and acceptance decisions |

### From assignments to acceptance

1. **Choose the team.** The default cap is three active participants, including the coordinator. Split storage and retry UI changes only if Task allows parallel work and the writers have isolated workspaces.
2. **Collect the results.** The coordinator answers questions and compares reports with actual changes. A fresh reviewer can take a seat when a builder finishes.
3. **Test one integrated build.** Interrupt the import after row 50. Retry all 100 rows and check every ID exactly once. Gather missing evidence or repair duplicates as needed. [Replay the example](https://github.com/KMerdan/pyramid-crew-orca/tree/main/tests/cr01).

## Try the source preview

Use Python 3.10+, Git and a system with `fcntl.flock`. These commands run a temporary project without importing a bot or starting a Worker.

```sh
git clone https://github.com/KMerdan/pyramid-crew-orca.git
git clone https://github.com/KMerdan/pyramid-task.git
cd pyramid-crew-orca
python3 -B prepare.py --runtime ../pyramid-task/plugins/pyramid-task
```

Look for `RESEARCH-101` as the one ready task. In the extracted release ZIP, use `python3 prepare.py` to check the bundled version. For a source bot, set up a separate test bot with [SOUL.md](bot/SOUL.md) and the [skill directory](bot/skills/pyramid-crew/).

### Inspect an existing project

Set `PROJECT` to the original project’s absolute path and `RUNTIME` to its authorized Task plugin directory outside that workspace. Honor any existing pin.

```sh
python3 -B crew_check.py --project "$PROJECT" --runtime "$RUNTIME" --json
```

`crew_check.py` only gives advice. Confirm the original checkout with its coordinator when `requires_original_root=true`. Pause handoffs on `resolve_hold`. With `--run`, `not_read` means the Run was skipped and pending questions remain unknown.

### See who acts next

The source preview has an optional [read-only view](https://github.com/KMerdan/pyramid-crew-orca/blob/main/docs/collaboration.md) for a summary prepared by the coordinator. It shows worker reports and verification results separately. Reply and hand work over in the original chat. The view ships separately from the copy link and ZIP.

## Compatibility and upgrades

The checks below apply to `0.3.0-preview` in this repository. For the published kit, follow the guide included in its ZIP.

- Bundled Task 5.3.0 skips Run reads. A Run check requires an identity-capable reader and an authorized `--prior` record saved at the original root. A copy compared with itself cannot establish ownership.
- Preview stops when shared locking is unavailable. Check active work in its original chat and keep the lock file intact.
- Existing imports do not auto-update. Settle active work, compare the Soul and skill changes and preserve your local settings.

[CLI and compatibility matrix](CLI.md) · [Staffing](bot/skills/pyramid-crew/references/planning.md) · [Orca operations](bot/skills/pyramid-crew/references/orca.md) · [Verification](bot/skills/pyramid-crew/references/verification.md) · [Recovery](bot/skills/pyramid-crew/references/recovery.md) · [Maintainer guide](https://github.com/KMerdan/pyramid-crew-orca/blob/main/MAINTAINING.md)

Crew uses Apache-2.0. The portable kit includes Task 5.3.0 under its original MIT license.
