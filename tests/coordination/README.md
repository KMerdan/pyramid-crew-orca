# Reproduce the Crew handoffs

These offline exercises use disposable Core projects, real guards, isolated Git
worktrees, two small Python modules and the [CR01 public query](../cr01/README.md).
The coordinator and reviewers are scripted. The routed exercise replaces the
model adapter before it creates the plan. No Orca session, hosted model, team
preset, sidebar or Monitor is needed. Use Python 3.10+, POSIX file locking and
Git with `worktree add --orphan`.

From a Crew source checkout, set `PYRAMID_REPO` to a full local Core Git
checkout with the two reviewed revisions. The runner extracts only the chosen
plugin to a temporary directory. It never checks out a different shared branch.

```sh
export PYRAMID_USAGE=off
python3 -B -m unittest discover -s tests -p test_coordination.py -v
python3 -B tests/coordination/replay.py --scenario small --mode core
python3 -B tests/coordination/replay.py --scenario join --mode crew
python3 -B tests/coordination/replay.py --scenario recovery --mode crew
python3 -B tests/coordination/conflicts.py
python3 -B tests/coordination/routed.py
```

The scripts default to `90fec01ab8`. Add `--revision 54710c4092` for the
original CR01 Core. Each invocation emits one JSON record to standard output.
Keep diagnostics local. A nonzero exit means the expected workflow did not
finish.

## What the results establish

- `reviews.json` retains the event types and test observations from two
  completed native reviews of synthetic CR01 files. Both Workers succeeded and
  all nine unit tests passed. The first Worker asked a question before reporting.
  The second observed duplicate 050 and missing 051 in 100 rows, with exit 1.
  Tests regenerate both files and match their hashes and per-ID results.
  Envelope IDs, repeat delivery, cancellation and late delivery are simulated.
  This replay cannot verify a live wakeup or Item update.
- `small` runs the single implementation and an independent scripted query.
  `join` splits persistence and retry. The storage module returns a zero-based
  last index. The injected retry bug treats it as the next offset. Both local
  unit checks pass. The joint run writes 050 twice after the interruption and
  fails the gate. Core reopens only the retry entry point. Its new audit and
  both retry checks must pass before the joint gate, outcome and intent pass.
  The intent remains active. This greenfield plan has no shared inspection,
  coverage policy or mandatory project rule. The timeline records the returned
  empty inspection list and refresh boundary.
- `recovery` replays an unconfirmed dispatch and an unanswered question, saves
  an unmerged patch via Core checkpoint and discards the in-memory patch.
  A fresh CLI process checks the owner, lease, checkpoint and retained digest.
  The coordinator compares the reference with the local draft, pauses and
  resumes the same actor, and reloads the saved group before the joint audit.
  Only the matching local draft is eligible for integration. Compare patch counts,
  failed and passing gates, and final candidate with `join`. `routed.py`
  exercises the separate Check interruption, including reuse in a new process.
- `conflicts.py` reduces capacity and available worktrees, races the second
  claim, adds a shared generated file, then writes outside the allowed scope.
  The competing claim survives. No writer starts for the failed batch. The
  unexpected patch stays outside the integration root.
- `routed.py` counts attempts at the model boundary. A current result needs
  one Check across concurrent scanning and restart. A missing proof needs
  one execution and a fresh audit. Defect and stale cases need a second
  execution and reject the old receipt. Approval denial stays pending after
  one attempt. An offline Check resumes after simulated host recovery.
  A waiting sibling sends nothing until the prerequisite audit releases it.

In both replay modes, `assignments` counts initial Core claims, `merged`
counts the first group's patch applications, and `rework` counts scoped
repairs. The Crew mode additionally checks the advisory handoff and simulated
receipt decisions. The timer covers local scripted orchestration through
intent audit. `handoff_s` measures the local result check after a simulated
report. Native waiting, usage and human intervention remain unmeasured.
