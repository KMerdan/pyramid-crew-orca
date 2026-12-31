# Coordinate Orca work

Resolve `orca` via the installed orchestration skill. Read `skills get orchestration` once, local help and, in bots, `skills get orca-cli --reference items`. Fall back to project chat and a handoff if unavailable. Confirm Items and workers by receipt.

## Items and decisions

Skip Items for quick answers or previews. For each commitment verify the linked Item ID or search by request URL in this bot. Create only if absent. Keep its Run in the original chat. Never match by title or repeat an uncertain creation.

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

Count a supervising parent bot as reporting contact. Without nesting, its coordinator worker executes serially. The parent can launch a fresh read-only reviewer when capacity frees. Return evidence to the coordinator for routed checks and submission. Without independent capacity keep the gate pending.

## Wake loop

Follow [dispatch](dispatch.md). In each brief include this return protocol.

> Follow the Worker preamble. If blocked, use `ask`, then end your turn. Resume on the original reply. Use `send --type worker_done` once with Task, Dispatch, candidate, outcome, check exits and evidence. A completed investigation can report a failing test. Plain status never wakes the coordinator.

In the original coordinator chat follow receipt `next` and process every wake.

1. Match the [private checkpoint](recovery.md#private-checkpoint) to `task-list --environment local --run ID` and `dispatch-show --environment local --task ID`. Reconcile uncertain, cancelled and late results. Never consume another chat's mail.
2. Answer pending questions first, including handled mail found via `inbox --environment local --terminal run:ID --pending-questions`. Use `reply --id MESSAGE --body TEXT`. For an owner decision send a holding note with `--thread-id MESSAGE` to the asking Dispatch. Wait for the decision before replying.
3. Distinguish status, escalation and worker_done. On completion inspect actual results, exit codes and remaining proof. Check message ID and already integrated patch before acting. Reconcile duplicates without repeating effects. Record the disposition. [Verify](verification.md) every integrated member and saved join before another batch.
4. Reuse existing ready Tasks after rechecking prerequisites. Continue safe siblings. Name next action, owner and wake condition or exact blocker. End the turn on wait. No polling.

For local Tasks use `crew_check.py --project ROOT --runtime RUNTIME --prior FILE --run RUN --watch TASK` only with authorized continuity and a published head. On `run_observation=not_read` keep the hold. Have the original coordinator check tasks and questions in the original chat. Discard changed bindings. After reconciliation omit Run flags and check each saved `--batch NODE` with any `--join GATE`.

Use Waiting only for external dependencies. When authorized use bounded `automations watch-pr`, link it to the Item and compare head and checks on wake. Never enable recurring checks or approve a PR by default.
