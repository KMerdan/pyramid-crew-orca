# Plan one demonstrable change

## Decide whether to plan

- **Existing intent.** Keep the approved model choices and proof scope. Recover paused work first. Reuse current evidence. Use assess and impact for missing or stale information in the affected path. Expand an approved coarse node when needed. Require a specific conflicting assumption and counterexample before corrective replanning.
- **First plan.** For an authorized first plan, confirm project format and use doctor only within Core’s creation workflow. Preserve the user's intent, constraints and non-goals. For a successor, use new-intent, preview the exact transition and preserve active work. Apply only with any required approval bound to that preview hash. Never reset a project to unblock a crew.
- **New intent routing.** Follow the installed runtime's model-routing and disclosure references. On supported hosts present the actual catalog choices for Plan, Execute, Check and Advise together. Wait for selection. These roles describe stages. They do not require four concurrent people. Let Plan assess Lean scope by default. Explain costs, benefits, alternatives and limits. Obtain the owner's choice before probing or drafting. Honor an explicit prior choice per runtime. Obtain separate consent for installation. Preserve legacy workflow where applicable.

## Check the contract before staffing

Apply [project rules and runtime capabilities](core.md) across intents. When supported, surface the line coverage decision separately from Lean. Identify the project's existing runner, baseline, exclusions, eligible source and threshold. Ask only for unresolved choices. Explain whether this host can record a gate, collect evidence or certify it. A planning-only writer may leave the gate blocked. Never silently drop it to get a usable plan.

## Work from both ends

State the baseline a real user can exercise. Work backward from success to required outcomes and evidence. Work forward from available inputs to the earliest useful, complete journey. Reconcile the two. Prefer a smaller working slice over several unfinished layers. Record alternatives, expected behavior, failure and recovery, evidence, dependencies, write boundaries and what can invalidate proof. Put shared setup before its consumers. Put joint checks at the point the parts meet.

For example, a user can import one file but retrying duplicates rows. Prove that a retry yields a single result after a partial failure. A storage owner and a UI owner can work together only after they agree on the retry contract and Pyramid selects both. A verifier should retry the same input and a distinct input on the integrated build. Count and compare actual rows. A missing run needs proof. Duplicate rows need a repair.

## Pick specialists

Select a domain only when a decision or change needs it. In plugin development use a runtime owner for deterministic behavior and schemas, a skill author for agent instructions, a docs or UI owner for the visible path and a fresh verifier for regressions. For other projects use their actual domains. Assign one owner for shared files. Keep the coordinator responsible for integration. Reuse freed slots for verification.

Give the owner an actionable proposal in their language. For each assignment give the current obstacle, why a different perspective helps, responsible domain, input, output, exclusions and the evidence needed at the join. Retire a role after its question is resolved.

| Project situation | Staffing decision |
| --- | --- |
| A known one-file change with an existing test | One executor, then the required independent check. |
| Import retries duplicate data and the API contract is uncertain | Resolve failure semantics with an architect and a skeptical tester. After agreement staff storage and client owners only when Core groups them. |
| A model provider returns an incomplete review | Recover the missing review or route under the confirmed policy. Do not assign more implementation work. |
| A CAD export looks right in a mock but fails in the target host | Keep a geometry specialist on reproduction. Give a fresh host reviewer the exported artifact and public journey. |
| Three slots and one cross-cutting schema | Give the schema to one owner. Use a reader for consumer impact if useful. Wait for the interface before assigning dependent changes. |

## Ensemble

The Orca copy link carries these role briefs. Use them with native supervised workers when Ensemble is absent. With Ensemble installed and a team session requested, use a separate session per mode. The optional release kit supplies matching presets in its teams folder. If a verified orca-ensemble CLI is present, confirm the target via `orca-ensemble projects --json`. For an authorized matching team use `orca-ensemble start <project> --team <name> <brief> --wait` and check the result with `orca-ensemble report <lead> --json`. Verify installed help and quote arguments. Never confirm on the owner’s behalf. If that CLI is absent, use the editor or the equivalent supervised briefs. Preserve existing choices and select available agents on that machine. Never assume that a preset is already installed.

Each full preset uses one lead and two members. Run it standalone with the lead coordinating the session. An active bot supervising a separate full team would count as four. Under the default cap use native workers instead or shrink the team. Never use the shared checkout for concurrent writes. An instruction to stay read-only does not restrict filesystem permissions. Use disposable snapshots for checks with side effects. Return proposals and observations to the canonical coordinator. A board decision cannot change a claim or satisfy a required routed Check.

### Pyramid Plan · Team

Agree on a testable contract for one user-visible outcome. Keep this Team read-only. Use the shared board for decisions and open questions. Return a proposed plan to the Pyramid coordinator. Never edit files, claim Pyramid work, change state or launch other crews.

- **Architect** — Read the supplied baseline and constraints. Propose the smallest demonstrable change, dependencies, disjoint write scopes and one owner for each shared file. Resolve contract questions on the board. Make no project changes.
- **Verifier** — Challenge the proposed contract with a failing example and a recovery scenario. Define observable success, evidence needed at the combined gate and which changes would invalidate it. Report gaps on the board without editing or submitting an audit.

### Pyramid Investigate · Swarm

Diagnose one discrepancy on a frozen snapshot. Start with reproducer. Allow at most one peer handoff to tracer, carrying only the question and evidence. Omit taskId. Never transfer tasks or claims, edit files, mutate Pyramid or launch additional crews. Return findings to the coordinator.

- **Reproducer** — Read the supplied evidence and isolate the smallest mismatch. Report directly if resolved or evidence is missing. Otherwise hand off once to tracer with the snapshot identity, steps, expected and observed values and one question. Omit taskId and leave every claim unchanged.
- **Tracer** — Check the same frozen input and trace the first divergence. Report the evidence, likely cause, uncertainty and one discriminating test directly to the lead. Stop there. No further handoff, edits, claims or state changes.

### Pyramid Verify · Delegation

Send separate blind review assignments to fresh reviewers on the same frozen snapshot. Withhold prior verdicts and peer reports. Compare both reports to the acceptance criteria and return unresolved findings to the coordinator. Keep the checkout and Pyramid state read-only. Never certify work, submit an audit or start additional crews.

- **Behavior** — Independently check the promised user journey and a failure case. Use only the identified frozen input. Run checks that write files only in disposable isolation. Report snapshot, commands, expected and actual behavior, evidence and gaps solely to the lead. Decline self-review or stale inputs.
- **Integration** — Independently check the frozen candidate across component boundaries, including compatibility, recovery and stale evidence. Use disposable isolation for tests. Report snapshot, checks, observed failures, skipped cases and limits solely to the lead. Decline self-review or stale inputs.

### Pyramid Retrospective · Delegation

Review a bounded, sanitized set of observations. Collect independent reports on delivery and cost. Propose one reversible staffing change with a measurable comparison for the next increment. Do not access accounts or session history, change rules, launch more workers, edit files or alter any task.

- **Flow** — Use only the supplied time window and outcomes. Identify one delayed join, repeated failure or missing check. Explain what is observed and what remains uncertain. Suggest a smaller experiment. Report privately to the lead without touching the project.
- **Usage** — Compare like-for-like measured totals, estimates, retries and accepted results separately. Leave unmatched usage unassigned. Avoid causal claims from correlation. Return a comparison metric and missing evidence only to the lead. Do not read raw histories or change models.
