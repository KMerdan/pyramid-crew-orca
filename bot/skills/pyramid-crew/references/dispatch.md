# Execute one safe group

## Count actual people and workspaces

Read the matching Core orchestrate skill, parallel-execution reference and [Orca placement guide](orca.md). Limit participants to the smaller of host capacity and approved budget. Subtract already occupied slots outside this group, including a parent bot if the project coordinator is a different agent. Include the coordinator in the remaining slots. If none remain, wait for capacity. Reserve resources for required model work. Keep one ledger across all projects and mechanisms.

Example with three slots. If this bot can coordinate in the project, it may retain one task and supervise up to two builders. If the bot must delegate coordination, the project coordinator has at most two slots including itself. Where nested dispatch is unavailable use one serial project worker. A separate Ensemble lead plus two members leaves no fourth seat for a supervising bot.

## Read, reserve and claim

1. Confirm the selected pin, authoritative root, owner and live context. Read `inspect --parallel-ready --max-agents N` with that actual capacity. Use **only the first group**. If capacity changes, query again. Never splice, reorder or shrink groups yourself. No safe group means use the serial ready query and take skill when valid.
2. Read claimed or prospective contracts for shared writes, assets, generated outputs, evidence, required rules and assurance. Treat ambiguous wildcard or directory intersections as conflicts even if an older build grouped them. Verify a common source base and separate worktrees for every concurrent writer including the retained one, plus a reliable integration path. Without those conditions choose serial execution. A branch name omits dirty input. Never copy a live project state directory to coordinate a second writer.
3. Privately keep group ID, join gate, inspection refresh boundary, task IDs, actors and candidate. Serialize canonical claims with each `claim_guard`. Replace it with the corresponding post-take `packet.mutation_guards.task` for subsequent updates. On any claim failure launch nobody, release only successfully claimed and unattempted nodes with their refreshed guards, and inspect again.
4. Retain one task with the project coordinator. Reserve graph workers before helpers, bounded by `recommended_subagents`. For a routed task follow the bound model for the actual operation, including retained work. The host may apply the proposed patch, run checks and return observations to that model for the terminal result. Never replace a routed receipt with an Orca report.
5. For useful remaining capacity follow Core's intra-task-helpers contract. Attach a read-only `helper-job-v1` to the retained task with one question, snapshot, scope, deadline, budget and join point. Use advise for research and review for review. Validate the `helper-result-v1`. Prevent hidden nesting or extra claims.

## Supervise in Orca

Use the installed orchestration guide and its parallel-start or coordinator-loop references as applicable. Reuse the bound Run or create one for the current objective. Use `orchestration run-create --environment local --objective <outcome>` only when a new local Run is necessary. Keep a private mapping of Core context, node and actor to Orca Run, Task, Dispatch, workspace and candidate. A Run can outlive a turn. Never create another Run to compensate for an uncertain launch.

Give each builder a private brief outside tracked source. Include only the authorized task packet, actor, base identity, isolated target, allowed paths/assets, non-goals, commands, required proof, reporting contract and join it must leave to the coordinator. Finish with the placement line when required by the host. Use this boundary

> Check the expected base and stop before unexpected writes. Never mutate Pyramid, launch subteams, publish or perform the shared join. Return a scoped patch or local commit, an agent-result-v1 draft, commands, observed results, skips and evidence locations. Report a failing test even when your assignment to investigate it succeeded. Ask the coordinator when blocked.

For a local bot using a new child worktree for an Item, after verifying placement, claims and agent availability

```sh
orca orchestration worker-start --environment local --run "$RUN" --item "$ITEM" --worktree new-child --repo "$REPO" --base-branch "$BASE" --agent "$AGENT" --spec-file "$BRIEF" --json
```

Use a verified repo selector such as `id:<repoId>`. Omit repo for a same-project Git worker from a project chat. For an existing workspace pass the exact selector without creation flags. Link every local worker for an Item from the bot chat, reviewers included. Omit Item flags outside bot context. On a paired server use the placement reference and `--on` instead of local environment and Item flags. Verify returned baseRef and actual inputs. Keep remote paths, credentials and permissions local to that host.

Use Orca task dependencies only for ordering unconditional jobs. Worker success can carry failed tests. Launch a contingent assignment only after reading its prerequisites and rechecking Core. Follow the receipt and [wake protocol](orca.md). For a failed or uncertain start, pause new launches, distinguish running from unstarted work, preserve deltas and [recover](recovery.md).

## Join

Verify each response against the authorized dispatch, current base, paths, assets and proof. Keep checkpoints and resource holds through waits. Integrate disjoint changes one at a time in the canonical root. Stop affected work on overlap, drift or missing inputs. Submit each result with its current task guard. Read `stage_checks` immediately. Use the saved effective refresh boundary for shared inspections and [verify](verification.md) before advancing. Only derive a new batch when the prior batch's audit obligations are resolved.
