# Build with supervised Orca workers

## Choose the coordinator

Run the Pyramid coordinator in the intended integration workspace. If the bot cannot work there directly, use one supervised coordinator in that existing workspace. Pass the project, intent, runtime, this protocol, allowed actions and remaining budget. Keep the bot as the reporting contact only. Never start two coordinators for one graph. Count the bot and all active descendants once. If nested workers are unavailable, work serially.

Resolve Orca's CLI for the current host using its installed skill or ORCA_CLI_COMMAND. Use the version-matched `orca skills get orchestration` guide, including placement and recovery references when applicable. Check `orca agent installed` on the execution host. Honor the requested agent and Pyramid's model route. For a bot without a project, follow the placement-and-remote reference. Resolve the host, project ID and worktree via host list and project setups. Use an available agent in line with the guide. Check both the host and the workspace. Agent installation alone cannot prove that a required model or tool is available.

Use the selected project's trusted Python 3.10+ runtime. Read `skills/orchestrate/SKILL.md` from the matching Pyramid distribution. For a project coordinator, typical local queries are

```sh
python3 -B "$CLI" validate --project "$ROOT" --json
python3 -B "$CLI" inspect --project "$ROOT" --parallel-ready --max-agents "$SLOTS" --json
```

Set CLI to the absolute Pyramid entry, ROOT to the authoritative project root and SLOTS to remaining capacity including this coordinator. For a single serial task use the take skill and the ready query. Resolve outstanding claims first.

## Prepare one batch

1. Use only the first returned group. Save its join gate, inspection boundary, actors and task IDs privately. Confirm independent write, asset, generated output and evidence scopes. Treat ambiguous wildcard intersections as conflicts, even when older runtimes group them. If independence, isolation or patch integration is uncertain, work serially.
2. Verify the exact base and the ability to create isolated worktrees for every writer, including the retained task. Pin the matching trusted runtime outside an evictable cache before long jobs. Use the runtime’s checkpoint and resource-claim procedures before waits or transfers. A new Orca worktree can start on the repository default branch. Specify the intended base and verify the actual tree before edits. A branch name alone cannot carry uncommitted input. Resolve missing source changes before dispatch.
3. Claim tasks sequentially in the canonical root with each claim_guard. Retain each returned packet and use its refreshed mutation_guards.task for later mutations. If a claim fails, launch nobody, release successful claims with fresh guards and inspect again. Keep one task with the coordinator. Reserve graph workers before read-only helpers. Respect recommended_subagents.
4. Send each executor only its authorized packet, actor, isolated workspace, expected base, join instructions and reporting contract. Follow the runtime's model-routing reference for routed work, including the retained task. A host worker may apply a routed proposal and return observations. A different agent's answer cannot replace a required routed result.

For spare capacity follow the runtime's intra-task-helpers reference. Bind each read-only helper-job-v1 to the retained task, one question, a snapshot, a budget and a join point. Check the helper-result-v1 against those inputs. Use advise for scoped research and review for review. Never transfer ownership to a helper or let a worker dispatch untracked agents.

## Launch and reconcile

Use a fresh supervised worker for new work. Example local launch from the same Git project after claims, adapting to the installed CLI

```sh
orca orchestration worker-start --environment local --worktree new-child --base-branch "$BASE" --agent "$AGENT" --spec-file "$BRIEF" --json
```

For a bot creating a child include `--repo id:<repoId>` from the target host. For an existing workspace use its exact selector without creation flags. From the bot's own chat link every local worker for an item, including reviewers, with `--item <n>`. For a remote start follow placement guidance with `--on <server>` and omit both the local environment and item flags. Verify the returned baseRef and the actual source before work. Never assume local paths or credentials work on a second host.

Include this instruction in a builder's brief

> Confirm the expected base before editing. Work only inside your assigned scope. Stop before unexpected files, dependencies or generated changes. Do not modify canonical Pyramid state, create nested assignments, publish or perform the join. Return a scoped patch or local commit, an agent-result-v1 draft, test evidence and unresolved risks. For routed work, return the requested observations to the selected executor.

Track Run, Task, Dispatch, workspace, candidate and Pyramid node together privately. After launch follow the receipt and Orca's wake and reply protocol. End the turn when instructed. Use the run's worker-list and dispatch-show for reconciliation. Answer requests through the original Run. Let the worker report once. Bind the response to the current dispatch and input. Use `orchestration send --to dispatch:<id>` in the coordinating chat for the same author's repair. Never reuse that conversation for independent review.

On an uncertain start, loss or interruption inspect worker state and preserved outputs first. A timeout or fenced dispatch cannot prove exit. Never retry a possibly live writer. Preserve a recoverable patch and evidence, then use guarded pause, blocked or release as appropriate before interrupting. Reconcile late results before reassignment.

Integrate disjoint patches one at a time in the canonical root. Check actual paths, assets, outputs and base before each update. Stop on drift or conflict. Submit implemented results with each refreshed task guard. Read stage_checks immediately for routed work. Preserve successful implementations when checks are pending. Follow [verification.md](verification.md) before advancing the batch.
