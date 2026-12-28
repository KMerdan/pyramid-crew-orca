# Bind the right Pyramid runtime

## Read-only intake

1. Confirm the authorized host and existing worktree before any lookup. Never create a directory to test an old path. A missing `.pyramid/project.json` with other project traces requires [recovery](recovery.md). For a new workspace propose a plan without creating files.
2. Honor project pins and host precedence. Use a trusted plugin, verified standalone skill or portable runtime outside untrusted project content. For standalone run `python3 -B scripts/pyramid_skill.py verify --project ROOT` from the installed skill and use its verified interpreter, CLI and skills. A source directory alone is insufficient.
3. Use Python 3.10+, absolute paths and an explicit project. Validate before inspecting. Compare full plan contexts across replies. Discard invalid or mixed results. Refresh once on drift, then report instability. Missing fields are unknown. Skip doctor because it can compile outputs.

```sh
export PYRAMID_USAGE=off
python3 -B "$CLI" validate --project "$ROOT" --json
python3 -B "$CLI" inspect --project "$ROOT" --status --json
python3 -B "$CLI" inspect --project "$ROOT" --continuation --json
python3 -B "$CLI" inspect --project "$ROOT" --pending-audits --json
```

The kit's optional `crew_check.py` summarizes intake. A link-only copy can use these reads directly without Monitor or Ensemble.

## Detect capabilities on the target host

Read installed skills, top-level and relevant subcommand help, capability declarations and response contracts. Equal versions can differ. Flags alone cannot prove enforcement. Never probe by mutation.

- **Identity.** On new hosts, handoffs or different paths use `inspect --identity` if available. Check status, role and comparison even on exit zero. Require a verified live source. A guard only detects mismatch. Confirm root, worktree, owner and active claims separately, especially without identity support.
- **Rules.** When available query `inspect --rules`. Check authority, freshness, scope, conflicts and required proof against planned and actual changes. Brief Plan and executors within disclosure limits. Preserve explicit instructions on older hosts and flag enforcement gaps. Never invent or waive rules.
- **Coverage.** Separate `models run --help` advertising `--coverage-gate` from collection and [acceptance](verification.md). A writer unable to preserve the plan format must stop before edits or lifecycle changes.
- **Model changes.** Keep confirmed routes across hosts and replans. Only on explicit request use supported `models reselect`. Obtain target catalog choices, preview effects on leases, checks, holds and notes, obtain required approval and bind apply to that preview and current context. Rerun invalidated work on its new route.
- **External reads.** Follow [feedback](feedback.md) for snapshots, attribution and inventory. External observations supply no task packets or mutation guards.

Verify every writer before a batch. If a required feature is missing or writer compatibility unknown, keep the project unchanged, name the gap and continue safe analysis. Never downgrade for reset, restore, replan or new intent. Pin long jobs outside evictable caches.
