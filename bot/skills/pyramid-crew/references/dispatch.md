# Execute one safe group

## Select and claim

Read Core orchestrate, parallel-execution and [Orca placement](orca.md). Use the lower of host capacity and owner budget. Subtract occupied slots across projects, including a parent bot. Reserve routed calls. Include the project coordinator in N. With three seats and a parent, N ≤ 2. Wait at zero. Without nesting use one serial worker.

1. Verify pin, authoritative root, owner and live context. Query `inspect --parallel-ready --max-agents N`. Use **only the first group**, unchanged. Requery on capacity changes. Without a safe group use serial ready and take if valid.
2. Check rules, proof, assets, paths and generated outputs. Require a common base including dirty inputs, isolated worktrees per writer including yourself and a safe join. Serialize in group order on uncertainty, wildcard overlap or little gain. Never copy live Pyramid state.
3. Save the original group, join_gate and effective_refresh_boundary [privately](recovery.md). Claim serially in the canonical root with each `claim_guard`. Switch to post-take `packet.mutation_guards.task`. On any claim failure launch nobody, release only successfully claimed, unattempted nodes with refreshed guards and inspect again.
4. Retain one task with the coordinator. Prioritize graph workers over helpers within `recommended_subagents`. Use each operation's bound model even for retained work. After applying a proposed patch or running checks, return observations to that model for its terminal result. Require routed receipts.
5. With spare capacity follow intra-task-helpers. Bind a read-only `helper-job-v1` to the retained task with one question, snapshot, scope, deadline, budget and join point. Use advise for research, review for review. Validate `helper-result-v1`. Forbid nesting and extra claims.

## Supervise

Read orchestration's parallel-start or coordinator-loop. Reuse the bound Run. Only for a new local Run use `orchestration run-create --environment local --objective <outcome>`. Never duplicate an uncertain launch.

Brief privately outside tracked source with scoped packet, actor, base, isolated target, allowed paths/assets, exclusions, commands, proof and coordinator join. End with any required placement line.

> Verify the base. Stop before unexpected writes. Never mutate Pyramid, launch subteams, publish or perform the shared join. Return a scoped patch or local commit, agent-result-v1 draft, commands, observations, failures, skips and evidence paths. Ask the coordinator if blocked.

Verify placement, claims and agent availability. Let Orca create new worktrees. For a local bot Item use

```sh
orca orchestration worker-start --environment local --run "$RUN" --item "$ITEM" --worktree new-child --repo "$REPO" --base-branch "$BASE" --agent "$AGENT" --spec-file "$BRIEF" --json
```

Check `id:<repoId>`. Omit repo for same-project Git from project chat. For existing workspaces use exact selector without creation flags. Link Item workers including reviewers from local bot chat only. For paired servers replace environment and Item flags with `--on`. Check baseRef and inputs. Keep remote credentials and paths there.

Use dependencies only for unconditional jobs. Read prerequisite results including test failures and recheck Core before conditional starts. Follow the receipt and [wake protocol](orca.md). On a failed or uncertain start freeze launches, distinguish running from unstarted, preserve deltas and [recover](recovery.md).

## Join

Keep checkpoints and holds through waits. Match results to dispatch, current base, paths, assets and proof. Stop affected work on overlap, drift or missing inputs. Integrate disjoint patches once in group order in the canonical root. Use Core `--scope-check` only for a sole writer throughout. Submit each with its current task guard. Read `stage_checks` immediately. Refresh shared inspections at the saved boundary and [verify](verification.md). Resolve batch audits before selecting again.
