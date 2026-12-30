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

## Wake loop

Use [dispatch](dispatch.md) for approved work. Give each task a named next owner and wake condition. Keep its Run, Task, latest Dispatch, Core node, original batch, join and candidate together privately.

1. On a wake process all receipts. Follow `next`. Match Run, Task and latest Dispatch. Deduplicate only the same message ID. Read `task-list --environment local --run ID`, then `dispatch-show --environment local --task ID` for uncertain matches. Do not consume another chat's mail. A late or duplicate reply prompts reconciliation only.
2. Unblock questions first. Recover unanswered ones via `inbox --environment local --terminal run:ID --pending-questions`. Answer in scope with `reply --id ID --body TEXT`. Keep the original thread while awaiting owner decisions.
3. Read actual results including failing checks. Reconcile before retry. Integrate valid changes once. [Verify](verification.md) each implemented member and the saved joint outcome before a new group. For a blocked sibling continue independent authorized work.
4. Recheck any existing ready Orca Task before assigning it. Never duplicate it with a new spec. If no authorized action remains, record the blocker, owner and resumption condition. End the turn per receipt. No polling.

Workers follow the preamble. Use `ask` and yield when blocked. At completion use `send --type worker_done` once with Task, Dispatch, outcome and evidence. Plain status does not wake the coordinator.

For local Tasks use `crew_check.py --project ROOT --runtime RUNTIME --prior FILE --run RUN --watch TASK` only with authorized continuity and a published head. On `run_observation=not_read` keep the hold. Have the original coordinator check tasks and questions in the original chat. Discard changed bindings. After reconciliation omit Run flags and check each saved `--batch NODE` with any `--join GATE`. Never match by title.

Use Waiting only for external dependencies. When authorized use bounded `automations watch-pr`, link it to the Item and compare head and checks on wake. Never enable recurring checks or approve a PR by default.
