# Crew qualification

## 0.4.0 sidebar · 2027-01-02

The plugin now shows the live team and can start one. It runs as a trusted worker and asks for [more access](../README.en.md#access) than the 0.3.0 viewer. Tests used macOS 27.2.1 arm64, Orca 1.4.329, Python 3.12.13, Node 23.11.1 and Task 5.4.0.

| Check | Result |
| --- | --- |
| `npm run typecheck` and `npm test` | 152 unit and 60 Chromium cases passed. They use a simulated Orca bridge. |
| `python3 -B -m unittest discover -s tests` | All suites passed, including proposals and recovery walks against the real Core. |
| Independent review | Four rounds by an agent that wrote none of the code. The last round found nothing of medium severity or higher. |
| Access review in Orca | Orca asked for exactly the access that the README lists. |
| Reading real projects | The sidebar showed a team that was already at work in another project. It also showed the plan of a disposable project and proposed a team for it. Reading changed no files. |
| A real start | The owner pressed Start in the disposable project. One Codex coordinator opened with the full brief. The session in Orca’s reply was the one in its agent list. The coordinator ran the guarded intake, made its own worktree, asked which models to use and waited. |
| State after that start | The loaded code reported one team, a stopped coordinator and the owner’s turn. This matched Orca and Core. It was read through the same code outside the panel. The drawn panel was not compared. |

**Not seen in a real Orca.** The trial ended at the model question. Nobody has yet watched a started team claim tasks, open its Run, fill its seats, report or pass its checks. Those steps are covered only by tests. Folder, remote, SSH and WSL workspaces, Windows, Linux desktops and screen readers are also untested.

Known limits:

- A failed final check of the whole plan is offered again without saying that it failed.
- If only Orca’s agent list cannot be read, the next step can name the owner too early.
- A cleared or finished team can appear again when its old chat is used for something else.

## Native coordination and the snapshot editor · 2026-12-31

The sections below describe the earlier candidate. Version 0.3.0 of the snapshot editor was published after them. The hold still applies to the Bot link and the ZIP.

**Hold publication.** The source preview supports native coordination and optional local observation. Keep the existing public copy and the published ZIP in place until a clean host verifies import, Bot ownership and workspace switching. Do not advertise a speedup.

### Reproduce this candidate

The product inputs are [a6d0f735](https://github.com/KMerdan/pyramid-crew-orca/commit/a6d0f7350225c068430ce1004305ff3b7da360b8). The accompanying report is outside the package. Tests used a fresh Git archive on macOS 27.2.1 arm64 with Orca 1.4.328, Python 3.12.13, Git 2.56.1 and Node 23.11.1. Task 5.4.0 at `90fec01ab8` supplied the native projects. The [compatibility suite](../CLI.md#compatibility-and-upgrades) also exercises six earlier reader profiles and older V3 project creators.

| Check | Result |
| --- | --- |
| `python3 -B -m unittest discover -s tests -v` with `PYRAMID_REPO` and `CREW_BROWSER=1` | 84 Python tests passed, no failures or skips. The linked test also ran five Chromium cases. |
| `orca plugin validate view`, `inspect view`, `check view` and `test .` | Valid, two SDK tests passed. Five editor files, 23,699 bytes. Orca content hash `e539e4cf081a56510b3906981a9ea4c11e3b8910e917a0892be2ad0b94b9cfa7`. |
| `python3 -B tools/package_crew.py --pyramid-repo "$PYRAMID_REPO"` twice | Identical 262-file archives. SHA-256 `f1295c903f89063ce40d34b54fb5c5392935fbdf3183f26b28c0ae4d447a38e1`. |
| `python3 -B tools/compare_coordination.py --pairs 4` | 24 completed samples on the same Task revision. See the paired results below. |

The early macOS fixture compared two spellings of one temporary path. Resolving that path preserved its strict command check. A superseded trial encountered a legacy-state error during concurrent builds and was interrupted. Both later full runs passed that case. Final review also caught partial question records that incorrectly led to reply advice. The helper now requests reconciliation.

The [maintainer steps](../MAINTAINING.md#qualify-a-candidate) distinguish the copy, ZIP and editor. Keep host identifiers and raw messages private. Repeat native acceptance if the instructions, runtime, host, fixtures or routing change. Repeat the editor checks for any API, permission, binding or display change. Rebuild and verify every changed package.

### CR03–05 · Original conversation

The live exercise preceded the code freeze. The final helper was checked against the saved native envelopes, current Dispatch records and unchanged delivery hashes. One real Orca project chat supervised one Run. It received a question, replied on the same thread and received two completion messages without a manual reminder. Both independent Workers completed their assignments and each passed nine unit tests. No team preset, model route, Monitor or sidebar was needed. The coordinator compared each final file with all 100 expected rows, then applied a guarded audit to that isolated root exactly once. Both intents stayed open.

| UTC | Native evidence and next owner |
| --- | --- |
| 13:11:19 | Two distinct assignments on the same synthetic TASK-101 in separate projects. Both implementations were pending verification. |
| 13:11:26 | Reviewer A asked which result governed acceptance. The coordinator replied to inspect the final delivery and the retry sequence. |
| 13:11:55 | B reported success as a Worker. The delivery checker exited 1. File `6a510eeb2abf` had 100 rows, 99 IDs, duplicate 050 and missing 051. |
| 13:11:59 | A reported file `d9c7358c0bd0` with 100 IDs and correct values, exit 0. Both reviewers caught the separate incorrect value at 073. |
| 13:12:59–13:13:00 | Core put B in `needs-rework/failed` and A in `implemented/passed`. B's author must regenerate the delivery before fresh review. A's coordinator retains the intent decision. |

The [redacted records](../tests/coordination/reviews.json) contain synthetic evidence only. Replaying the actual receipts through the helper permitted one inspection per case. Injected repeats, old candidate hashes, replaced Dispatches, wrong Runs and ordinary status messages required reconciliation. Incomplete or contradictory questions also required a new read before any reply advice. The coordinator reconciles effects before recording a message as handled. These were replayed controls. A regular project chat has no Bot Item. **CR03 remains open for live Item reuse.**

Ten additional read-only assignments used the [portable briefs](../bot/skills/pyramid-crew/references/planning.md) on that Run. At most two specialists operated alongside the coordinator. No specialist claimed work or wrote to the graph.

| Group | Input, decision and stopping point |
| --- | --- |
| Plan | Architect and Verifier independently read the original plan. Both flagged that the split exceeded its write scope. A separate test plan assigns storage and resume paths and one joint gate. |
| Investigate | Reproducer isolated B's first difference to line 51. The only open question was the selected file. Tracer checked the same evidence and the generator. The deliberate delivery substitution matched the duplicate control byte for byte. |
| Verify | Behavior and Integration independently checked the frozen importer in memory. Both detected that line counts alone accepted corrupt prefixes. Fresh reviews on `4875c7e0f043` confirmed rejection and 50, 50, 0 additions. Separate process tests checked the on-disk behavior. |
| Retrospective | Flow and Usage examined two initial scripted pairs per scenario. Neither could attribute worker wait or model cost. Keep staffing unchanged and repeat with recorded handoff and usage evidence before expanding. |

Use one coordinator for a local read or a narrow change. Add one independent reviewer for a frozen delivery. Reserve two extra seats for separate perspectives only while an unresolved decision needs them. Release the seats before fresh verification. Core retains the chosen routes and owners.

### CR06–09 · Scripted transport with real Core

The [replays](../tests/coordination/README.md) ran with `54710c4092` and `90fec01ab8`. They use disposable Git worktrees, actual Core commands and an offline counted provider for routed tests. They exercise claims, audit and recovery. They do not measure a hosted model or prove a desktop restart.

- **CR06.** Two first-group patches applied once in order at the authoritative root. Reducing capacity changed the additional writer ceiling from one to zero. Claim contention released only the first new claim, kept the other owner and launched zero Workers. Shared assets and overlapping output suppressed the parallel group and called for serial work. An out-of-scope patch stayed outside the root.
- **CR07.** An unchanged candidate used one Check across a restart. Proof repair used two Checks and one implementation. A defect or changed candidate used two Checks and two implementations. Both rejected the stale receipt. Approval denial stayed pending after one attempt. An offline Check recovered with two calls and one implementation. The waiting sibling sent zero requests before the prerequisite and one after its audit. The prerequisite had its own Check.
- **CR08.** Storage and resume each passed alone. The joined candidate `909584205ce5` produced 101 rows with duplicate 050 after interruption and failed its gate. Repair reopened only the retry entry. The coordinator retained the storage check, repeated the affected review and joint gate on `4875c7e0f043`, then audited outcome and intent. The successful path returned all 100 records after exit 75 and two fresh processes. Both partial and full bad prefixes were refused without changing the file. The isolated plan had no shared inspection, mandatory project rule or coverage threshold.
- **CR09.** The recovery case discarded its in-memory patch. A fresh Core CLI read supplied the original owner, lease, checkpoint and retained reference for comparison with the local draft. Only the matching local draft was integrated. The coordinator retained the original assignment, pending question, group and join gate. It reconciled uncertain dispatch before any retry. An automatic Check was interrupted and resumed separately. Repeated and late reports never authorized a second merge or stale acceptance.

### CR10–12 · Optional collaboration view

The [capability table and reproduction steps](collaboration.md) distinguish the current Core read from the coordinator's approved notes. Native Run, Task, Dispatch, question and result observations came from the original coordinator. The editor reads an explicitly opened document with `workspace:read`. It cannot subscribe to Run mail, jump to another chat, dispatch work or write a verdict.

The two native cases were projected before and after their audits. Chromium also exercised working, waiting, missing proof, accepted and offline states, plus denied access, stale data, keyboard use and close/reopen. A real proof-only failure stayed implemented and pending with an evidence gap. The report flag and verification verdict are independent.

In two linked Git worktrees with matching task IDs and different candidates, switching A → B → A discarded late replies and preserved both roots. B could start at version 1 after A reached 12. A mismatched document or a denied second read could not advance the accepted version. Closing the viewer left the workflow usable. Reads changed no project files or evidence. Frame disconnects and workspace events were simulated. **CR12 remains open for native tab switching, reconnect and original chat ownership on a disposable host.**

### CR13 · Matched scripted trials

The table uses the final source in a separate run after the other local builds completed. Two earlier sets of 24 samples on the prior candidate also completed, one under higher concurrent load. The recovery fixture now includes a fresh process check, so results from different revisions are kept separate. Each pair used the same plan, fixture, audit order and candidate digests, a three-seat ceiling, no model route, no native Worker and no Monitor. Order alternated. Times cover the local replay through the final audit. The second timing measures a scripted report-to-decision check. It excludes native wakeup and dispatch. Unmatched or incomplete pairs stay in the output and are excluded from medians.

| Case | Mode | Complete / attempted | Median time (s) | Median decision (ms) | Repairs |
| --- | --- | ---: | ---: | ---: | ---: |
| Small | Core | 4 / 4 | 1.104 | 0.065 | 0 |
| Small | Core + Crew | 4 / 4 | 1.131 | 0.166 | 0 |
| Join | Core | 4 / 4 | 1.032 | 0.069 | 4 |
| Join | Core + Crew | 4 / 4 | 1.187 | 0.141 | 4 |
| Recovery | Core | 4 / 4 | 1.506 | 0.084 | 4 |
| Recovery | Core + Crew | 4 / 4 | 1.686 | 0.122 | 4 |

No required step was skipped and no injected fault was accepted. Both modes exposed the first failed join in each split run. The samples support no claim of a staffing speedup. No duplicate assignments or repeated patch applications occurred. Routed Check counts here are zero by design. Human reminders, live waiting, model consumption, estimates and unmatched usage are unknown. Real Worker comparisons would need the same proof threshold and measured usage per accepted outcome. Prefer the single-owner path while those measurements are missing.

### CR14–15 · Distribution and rollback

The local ZIP retained Task 5.3.0 `db2844c0a7e81641e82f0efbdf3fabf11af52ac6`, its MIT license and Crew's Apache-2.0 license. The pinned tree has no separate NOTICE file. The packaged example passed on that runtime and on a separately selected 5.4.0. All nine Markdown documents matched after isolated extraction. A customized copy from `01f2952` retained its files, settings, binding and original owner through a side-by-side trial and return to that copy. See the [recipient checklist](../CLI.md#change-a-recipient-copy-safely).

**Draft change note.** The source preview connects native handoffs to candidate evidence, adds joint and recovery checks, and offers a private read-only editor. Existing copies need an explicit update. The editor requires separate review. No shared link, installed runtime or model permissions changed.

**Hold CR14 and CR15.** On a clean Orca host, preview and import a disposable test link, compare all bodies and repeat both native outcomes without helpers. Verify Bot Item reuse and live workspace isolation, then repeat the upgrade and rollback with real preferences. Stop for cross-worktree data, duplicate effects, missing evidence or changed ownership. Return to the previous Bot and its original chat. Windows and other desktop hosts remain unverified. Decide on any version tag, release asset or public link change separately after acceptance.
