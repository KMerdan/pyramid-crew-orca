# Bind the right Pyramid runtime

## Read-only intake

1. Resolve the authorized machine and existing worktree using its local tools. Check the directory exists before any CLI, history or inventory call. If absent, report an unresolved location. Never create a directory to test an old path.
2. Prefer the project's approved pin. Otherwise use its installed plugin, an explicitly selected standalone skill or a trusted portable distribution. Follow the host's precedence rules. For an installed standalone skill, run its documented `python3 -B scripts/pyramid_skill.py verify --project ROOT` from the installed skill folder and use the verified interpreter, CLI and matching skills. A compatibility source directory alone is not an installation.
3. Keep the CLI outside untrusted project content. Use Python 3.10+ with `-B`, disable optional usage collection for a read-only check and pass an explicit project path. Check for the V3 marker `.pyramid/project.json`. Absence with other project traces is a recovery question. A genuinely new workspace can receive a plan proposal without creating files.
4. Validate the existing project, then query status and continuation. Read pending audits and the frontier only as needed. Compare complete plan contexts across replies. Discard mixed, invalid or stale results. If a context changes, refresh once and report an unstable view if it changes again. Treat omitted information as unknown. Avoid `doctor` in previews because it can compile outputs. Reserve it for the matching authorized creation or transition workflow.

Example for a confirmed existing project, with CLI and ROOT set to absolute paths in the target environment

```sh
PYRAMID_USAGE=off python3 -B "$CLI" validate --project "$ROOT" --json
PYRAMID_USAGE=off python3 -B "$CLI" inspect --project "$ROOT" --status --json
PYRAMID_USAGE=off python3 -B "$CLI" inspect --project "$ROOT" --continuation --json
PYRAMID_USAGE=off python3 -B "$CLI" inspect --project "$ROOT" --pending-audits --json
```

The optional kit's `crew_check.py` can summarize intake. A link-only copy works directly with the commands above. Never require the kit, Monitor or Ensemble to read a project.

## Detect capabilities on the selected host

Read the installed skill and reference for each operation. Start with top-level help, then the relevant subcommand's help. Use observed response contracts and capability declarations. Several builds can report the same version. A flag alone proves neither enforcement nor compatibility with an existing plan. Never experiment with a mutation to discover support.

- **Identity.** If supported, inspect `--identity` before a handoff, on a new host or if paths differ. Check status, role and any comparison decision in the JSON, even on exit zero. Require a verified live source for execution. A prior observation or identity guard only detects mismatches. Use [recovery](recovery.md) for ambiguity. With no identity API require independent confirmation of the actual root, worktree, owner and active claims.
- **Persistent principles.** Where `inspect --rules` is available, check authority, source freshness, scope, conflicts and required proofs against planned and actual changes. Give applicable requirements to Plan and executors within disclosure scope. Recording and enforcement may be separate. Do not invent, waive or retire a rule. On older builds keep explicit project instructions in the brief and identify gaps in automated enforcement.
- **Coverage.** Discover a planning option such as `models run --help` advertising `--coverage-gate` separately from an actual collector and current audit decision. Follow [planning](planning.md) and [verification](verification.md). A writer that cannot preserve the plan format must stop before edits or lifecycle changes.
- **Model changes.** Keep the confirmed policy. Only on an explicit request and a capable host follow the installed `models reselect` workflow. Obtain the target catalog and choices, preview effects on outstanding leases, checks, holds and notes, secure the required approval, then bind apply to that preview and current context. Re-run invalidated work under the chosen route. A host switch, replan or faster worker never authorizes model substitution.
- **External reads and activity.** Use [feedback](feedback.md) for optional snapshot, attribution and private inventory features. Never accept an external snapshot as a task packet or mutation guard.

On an unknown writer requirement or an unsupported mandatory feature, continue safe analysis, explain the precise missing capability and keep the project unchanged. Never fall back to an older writer for reset, restore, replan or a new intent. Verify every writer before starting a batch. Pin the chosen runtime outside an evictable cache for long jobs.
