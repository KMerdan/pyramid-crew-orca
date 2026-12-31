# Recover without creating two writers

Start with [safe intake](core.md) and the original Orca chat. Check project identity, current intent and revision, owner, lease, paused handoff, candidate content, resources and outstanding checks. Treat a Bot Item, a private checkpoint, a saved handoff and a current claim as different records. A newly imported bot inherits none of their authority.

## Private checkpoint

Before sending and after each receipt keep the owning chat, Item, Run, request, Task, latest Dispatch and question/message IDs with their dispositions. Bind worktree, intent, node, actor, frozen base, patch digest, integration result, original group, join, refresh boundary and evidence references. Use Core working checkpoints for drafts. Keep private details off the Item.

## Reconcile a dispatch

1. Check Core continuation and actual changes first, then match the saved assignment and outstanding [questions](orca.md#wake-loop). Use the installed `recovery-and-cleanup` guide. Read only the affected Run and worker, for example

```sh
orca orchestration run-show --environment local --id "$RUN" --json
orca orchestration worker-list --environment local --run "$RUN" --include-remote --json
orca orchestration worker-show --environment local --dispatch "$DISPATCH" --json
```

2. For an uncertain request inspect `request-show --request <id>`. Follow the receipt. A timeout, expired lease, vanished tab, abandoned dispatch, fenced coordinator or unknown liveness does not prove exit. Do not resend work, mail an unverifiable writer or silently take over with `run-use`. Contain only the affected work. Ask for the missing fact if needed.
3. Preserve any patch, uncommitted input, evidence, checkpoints and resource holds. Use guarded pause with a full handoff before a planned interruption. Record a real blocker through update or release an unattempted claim using the current task guard. Never release a possibly active writer for reassignment.
4. Establish that the old writer stopped. Reconcile late results against their actual inputs. For a planned transfer, resume through the installed handoff skill in the authoritative project. Reclaim an expired lease only via the documented Core path. Re-read all affected scopes and dispatches. A duplicate checkout stays a separate copy.
5. Never restart cancelled work without a new request. For a confirmed failed start, correct the cause first. Follow the returned recovery action and retry limit. Preserve the same task and prior dispatch identity when retrying a failed dispatch. Reuse a settled author for scoped repair by follow-up in the original Run. Use a fresh reviewer for independent evidence. If the worker was successful but proof is absent, collect proof instead of retrying implementation.

## Return a short handoff

Give the verified baseline and candidate, the last confirmed state, unresolved question and next safe action with owner. Keep sensitive routing details private. If another project can proceed, give it its own binding and use the same total capacity ledger.
