# Coordinate Orca work

Resolve `orca` via the installed orchestration skill. Read `skills get orchestration` once, local help and, in bots, `skills get orca-cli --reference items`. Fall back to project chat and a handoff if unavailable. Confirm Items and workers by receipt.

## Items and decisions

Handle quick answers and previews alone. Skip Item writes in previews. For commitments reuse the linked Item or search by request URL. Keep one per deliverable, including standalone reviews. Leave graph nodes in Pyramid.

```sh
orca bot item list --link "$URL"
orca bot item add --title "$OUTCOME" --done-means "$OBSERVABLE_TEST"
orca bot item show "$ITEM"
orca bot item comment "$ITEM" --text "$SAFE_EVIDENCE_SUMMARY"
```

Report candidate, effect, missing proof, next owner and relevant links. Omit guards, packets, private paths and raw logs. Use In progress for active work. For blocking owner decisions read the current version and combine the trade-off and all open questions.

```sh
orca bot item set "$ITEM" --expected-version "$VERSION" --status needs-you --comment "$CONTEXT" --ask "$QUESTION" --option "$A" --option "$B" --recommended 1
```

Recommend only a justified choice. Preserve pending questions. Re-read on conflict or reply. Never assume consent. Bind separate Core approvals to the current preview. Continue unrelated safe work.

Use `messaging-and-gates` and local help for `gate-create --task` on a specific undispatched task and `gate-resolve --id` to record the actual decision. Recheck stale inputs. Gates cannot change routes or satisfy audits.

Use `bot item done <n> --note <evidence>` only after meeting the Item criterion. A completed review may report defects.

## Placement and wakeups

For missing or remote projects follow `placement-and-remote`. Use `host list`, `project setups --environment` and `agent installed`. Verify host, project identity, worktree and actual base. Respect agent choices and data boundaries. Count authorized cross-bot specialists, share minimal facts and retain Core ownership.

Keep one project coordinator in the existing workspace. If a supervised worker coordinates, count the parent bot against capacity and keep it as reporting contact. Without nested dispatch, have the worker execute serially. When independent review is required, have the parent bot launch a fresh read-only reviewer once capacity frees. Return evidence to the coordinator for routed checks and submission. Without independent capacity keep the gate pending.

Use a supervised Run for independent, authorized assignments. Follow [dispatch](dispatch.md) and scope reads by Run ID. End turns per receipt. Wait for Orca wakeups without polling mail or steering via terminals. Read the whole batch before acting. Workers send `ask` and end the turn when blocked, then use `worker_done` once at completion. Answer in scope via `orchestration reply --id <message> --body <answer>`. For new decisions ask the owner while the worker waits on the same thread.

Reserve Waiting for external conditions. Only on explicit authorization use bounded `automations watch-pr`. Link the automation and PR to the Item and record the wake condition. On wake fetch current checks and compare the head. Never assume permission for recurring checks, account links or PR approval.

## Ensemble sessions

Use separate authorized sessions per [mode](planning.md#ensemble). Count a lead and two members plus any supervising bot. With three seats use a standalone lead, smaller team or native workers. Never dispatch the same work twice. Isolate concurrent writers and use disposable snapshots for tests with side effects. Read-only briefs do not enforce permissions.

Check local help, installed agents and optional kit presets. Preserve user choices and quote arguments. Select via `orca-ensemble projects --json`, run `orca-ensemble start <project> --team <name> <brief> --wait` and read `orca-ensemble report <lead> --json`. Never approve for the owner. Without the CLI use the editor or equivalent native briefs.

Inside a confirmed Ensemble session use `agent-team status` and `agent-team help <command>`. Follow the session's own protocol instead of native worker commands.

- Team lead records `brief`, waits for owner confirmation, then uses `kickoff`. Check the board for held tasks. An update is not completion.
- Delegation lead uses `delegate`. Collect private reports separately.
- Swarm passes only the approved question via `handoff`, then returns `report`.

End the lead turn after dispatch. On notification reconcile the full round and assign any unowned next step. Keep board tasks separate from Pyramid claims.
