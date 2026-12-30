# Bind the right Pyramid runtime

## Read-only intake

1. Confirm the authorized host, original root and worktree. Respect host precedence and project pins. Use a trusted plugin outside project content, a verified standalone skill or the compatible kit. Verify standalone via `python3 -B scripts/pyramid_skill.py verify --project ROOT` from the installed skill. Preserve its interpreter, CLI and skills. Separate the creation version from the trusted reader. Keep early V3 projects intact. Never supply a missing head or lock, or infer continuity from absent history.
2. Check help and schemas. Use POSIX shared locks, Python 3.10+ and absolute paths. Supply the original pin if present. Add `--prior FILE` for transfers only with permission to read that identity and its recorded root.

```sh
PYRAMID_USAGE=off python3 -B "$KIT/crew_check.py" --project "$ROOT" --runtime "$RUNTIME" --json
```

3. Without shared locks (including native Windows) report unknown. Never run raw validate, ordinary inspect or doctor for status. They can recover interrupted model changes or write outputs. Stop on busy locks, inaccessible roots, pending transactions or inconsistent results. Leave model recovery via validate and storage recovery to the authorized owner with the original Core. Never recreate a missing project.
4. Match context, live identity, registered checkout, intent and owner. For `not_compared` verify the original root first. Local candidates can be copies. Require Core continuity for transfers. Reconcile copies, claims and unsupported identity via [recovery](recovery.md). If `head_present=false`, report facts only. Keep `resolve_hold` even with continuity. Never claim, dispatch, review or close from it.
5. Report the next outcome, first group, serial constraints and missing prerequisites. A first group grants no authority. Respect Run holds even when tasks are ready. Match saved members with `--batch NODE` and their saved `--join GATE`. Separate awaiting_verification from pending_gates. An implemented gate can need review. Only audit_readiness reports readiness. Never infer acceptance.

## Before authorized work

- Follow bound Core orchestrate. Revalidate the root, full context, claims, recipient and guards. Check each writer's capabilities. Never downgrade. Pin long jobs outside caches.
- Use supported `inspect --rules` to verify authority, source, freshness, conflicts, scope and required proof against planned and actual changes. Brief every executor within disclosure limits. Preserve explicit instructions on older hosts. Stop affected work on unresolved or unreadable rules.
- Follow packet routes for all work. Check existing receipts and holds. Only on explicit request use supported `models reselect`. Present host choices and preview effects on leases, checks, holds and notes. Bind owner approval and apply to that preview and context. Recheck invalidated work.
- Separate coverage planning, collection and [acceptance](verification.md). Follow [feedback](feedback.md) for optional observations. They confer no mutation authority.
