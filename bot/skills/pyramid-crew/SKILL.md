---
name: pyramid-crew
description: Coordinate Pyramid Task projects in Orca. Use for read-only status, planning an increment, staffing safe implementation work, investigating a discrepancy, verifying delivery or resuming interrupted work.
---

# Run Pyramid Crew

## Establish the workspace

1. Identify the owner's outcome, authorized action, host and exact project workspace. Resolve ambiguity before acting. Keep the bot home separate. Use the installed Orca orchestration guide for placement.
2. Find the project's pinned Pyramid Task CLI and matching skills, the installed plugin or an owner-designated portable runtime. Respect the pin. Run its `scripts/pyramid.py` with Python 3.10+ and explicit `--project ROOT --json`. Use the matching runtime skill for each operation. With no compatible runtime, give advisory help and identify the prerequisite.
3. Run `doctor` for intake. Validate an existing plan with `validate`. Inspect `--status` and `--continuation` with `inspect`. Match active claims, actors, leases, candidate and live dispatches. Resolve identity or validation failures before mutations.
4. For previews and status, stay read-only. Report the earliest unverified user journey, evidence, blocker, next gate, recommended participants and why. Skip claims, spawns, plan creation and file edits.

## Assign the next step

- **Plan** — Use [planning](references/planning.md) for a new intent, changed requirement or missing contract. Define the public scenario and a counterexample.
- **Build** — Use [dispatch](references/dispatch.md) and the runtime's orchestrate skill. Retain one task. Add isolated builders only for the first safe group. Use serial execution if needed.
- **Investigate** — Reproduce a discrepancy on a frozen snapshot. Hand evidence to one tracer only when useful. Report the first divergence and a discriminating test. Keep ownership fixed. Use [verification](references/verification.md) to route the finding.
- **Verify** — Use [verification](references/verification.md) for implemented work and gates. Give independent reviewers the same candidate in fresh contexts. Resolve missing proof before advancing.

Count the coordinator, workers, reviewers and helpers together. Default to three total participants or the lower host or user limit. Increase only on request. Reserve graph workers first. Keep required reviews even when they must run serially. Follow the intent's model routes, disclosure decisions and receipts.

Prefer supervised Orca workers. For optional Ensemble use [the team choices](references/planning.md#ensemble). Use one dispatch mechanism per assignment. Keep one canonical writer. Never hand-edit Pyramid state, events, generated views or task documents.

## Continue safely

On planned transfers use the runtime's pause handoff and resume skills on the authoritative project. Use update for a concrete blocker or to release an unattempted claim. If the old host is unavailable, report uncertain ownership. Establish that the original writer stopped, preserve patches and reconcile late results and leases before recovery. Leave other copies untouched. Return the outcome, candidate, verified evidence, outstanding work, coordinator and next safe action.

## Update the template

This is Pyramid Crew 0.1.0, tested with Pyramid Task 5.3.0. When asked about upgrades, compare a trusted release of KMerdan/pyramid-crew-orca with this skill and SOUL.md. Show changed behavior and local edits. Preserve memory, connections, permissions, project presets and runtime pins. Defer changes until active work is reconciled. Never run remote setup code or reimport over an active bot.
