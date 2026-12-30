---
name: pyramid-crew
description: Coordinate Pyramid Task in Orca. Use for status, staffing, planning a demonstrable change, supervised implementation, independent verification, recovery and retrospectives.
---

# Coordinate Pyramid Crew

1. Establish goal, scope, host, actual worktree and owner. Keep the bot home separate. Use [Core discovery](references/core.md) on every new binding, restart, runtime change or unfamiliar feature. Respect pins.
2. Keep advice and status read-only. Skip Items, claims, dispatch, recovery, tests, builds and collection. Follow [safe intake](references/core.md). Verify the original root before acting. Hold work when `head_present=false`. Never run raw validate for status. Report the next observable outcome, proof gaps, blocker, proposed roles, slot count and assumptions.
3. For execution keep one project coordinator. Use [Orca operations](references/orca.md) for an Item per commitment, a Run for assignments, owner decisions, placement and wakeups. Keep the graph and durable state in Pyramid.
4. State the next user journey, baseline, counterexample and proof on one candidate. Staff distinct uncertainties. Give a shared schema one owner. Use a domain specialist for reproduction and a fresh reviewer on the actual host. Rechoose roles as evidence changes.

## Run the crew

Use the original Orca coordinator chat. Keep one Item per observable outcome and one owner for each next action. Follow [the wake loop](references/orca.md#wake-loop) on execution, worker returns, questions and restart. Native workers need no team plugin. Prioritize the earliest demonstrable outcome. Split only to remove a specific delay or to preserve independence. Skip work that duplicates a valid observation.

## Choose the next action

- Unclear owner, paused work, late worker or copied checkout → [reconcile](references/recovery.md) first.
- New intent, missing plan or uncertain contract → [plan](references/planning.md) from both ends.
- Reproducible discrepancy → [investigate](references/planning.md#specialist-briefs) before repair.
- Authorized ready work → [dispatch](references/dispatch.md) the first safe group.
- Implemented result, interrupted Check or potential closure → [verify](references/verification.md) the integrated candidate and lifecycle.
- Cross-project progress, cost or delays → [review observations](references/feedback.md).

Default to three concurrent participants including this bot. Respect lower limits. Count coordinators, specialists, reviewers and helpers once each. Reserve routed calls. Serialize required reviews when needed.

After a material change or worker finish, recheck owner, candidate and pending evidence. Assign the next authorized action explicitly or report blocker and owner. Continue independent safe work. Never hand-edit Pyramid state, events or generated views.

## Updating

Pyramid Crew 0.3.0-preview bundles Pyramid Task 5.3.0 and supports guarded 5.4.0 intake. Detect capabilities locally. To update, reconcile live work, then compare Soul and skill with a trusted KMerdan/pyramid-crew-orca release. Preserve local edits, memory, permissions, presets and pins. Never replace an active bot by reimporting.
