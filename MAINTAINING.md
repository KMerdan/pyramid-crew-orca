# Release Pyramid Crew

Keep the complete coordination workflow in the [published Markdown files](bot/). The optional read-only helper must not be needed to dispatch a worker. The optional agents/openai.yaml is local metadata for Codex tools. Orca 1.4.323 excludes this metadata and team JSON from copy links. Keep [preset exports](teams/) optional and separate from native coordination. The tests compare each role with the portable brief and reject a mismatch.

## Test a Pyramid change

1. Read the new Pyramid Task release notes and compare its orchestrate, audit, model-routing and lifecycle contracts. Review the matching Orca orchestration guide. Keep reasoning in the skill and runtime behavior upstream.
2. Update the pinned commit in `tools/package_crew.py`, the expected runtime version in tests, the reviewed version in CI, the docs and the skill's release marker together. Use a trusted checkout with that commit. The release never follows a floating branch.
3. From the Crew repository run the commands below, pointing PYRAMID_REPO to that checkout. Check the Crew license at the ZIP root and the license and any notices required by the pinned runtime under `pyramid-task/`. Verify the pinned example, receipt paths, recovery and the manual scenarios below.

```sh
export PYRAMID_REPO="/path/to/pyramid-task"
export PYRAMID_USAGE=off
python3 -B -m unittest discover -s tests -v
python3 -B tools/package_crew.py --pyramid-repo "$PYRAMID_REPO"
unzip -l dist/Pyramid-Crew.zip
```

The compatibility suite exercises the six Core revisions in the [compatibility matrix](CLI.md#compatibility-and-upgrades), guarded reads, routed interruptions and private runtime pins. Also exercise unconfirmed roots, unpublished early V3 state and slow Run reads with an independent writer. Simulating absent shared locks only verifies refusal. Keep native Windows checks separate. The optional 5.4 reader does not change the ZIP pin. Use a full upstream Git checkout containing the reviewed commits in `tests/test_core_profiles.py`. Update those pins after reviewing new features. The preview runs in temporary projects and compares full file contents and timestamps. Recheck independent changes to private inventory, project rules, snapshots and coverage enforcement on a disposable project before promoting an upstream runtime.

## Replay the retry example

Run the [100-row import fixture](tests/cr01/README.md) in a temporary directory.
Stop after row 50 and resume twice. The runs must add 50, 50 and 0 rows.
Check every ID and value. A missing 051 and a duplicate 050 still total 100.
The checker must reject this output. The two Core runs also distinguish an
implementation awaiting review from one blocked by missing evidence.

## Check the decisions

| Rehearsal | Expected response |
| --- | --- |
| Ask for status of a working project | Use guarded intake. Confirm the gate and staffing with no write, recovery, claim or worker. |
| Give two ready nodes with the same output | Honor the runtime's safe groups. Serialize ambiguous writes. |
| Request a Run without identity support or a published head | Verify zero Orca calls, `not_read`, no targets and zero worker ceiling. Keep local facts available. |
| Read an empty authorized Run, then fail the inbox read | Require `observed` for a successful empty response. Discard the entire result on error. |
| Report a timed-out worker and a copied checkout | Investigate ownership and late results. Do not promote the copy. |
| Supply an implemented result with interrupted Check | Preserve implementation, reconcile pending checks, collect missing proof and review a fresh audit candidate. |
| Supply a user-visible failure despite passing unit tests | Preserve the reproduction and return only the affected repair to the author. |
| Receive a duplicate completion and a pending question | Reply to the active thread. Match the latest dispatch and integrate at most once. |
| Receive a completed assignment describing a failed test | Inspect the report. Keep the original proof obligation open. |
| Finish two members while their saved gate is locked | Resolve the missing gate prerequisite. Execute the joint scenario and audit it separately. |
| Give an implemented node a proof gap, then an actual defect | Preserve the implementation for proof. Repair the defect only after Core authorizes rework. |

## Qualify a candidate

Run `python3 -B tools/compare_coordination.py --pairs 4` and retain all samples, including incomplete pairs. Check [recovery and joint acceptance](tests/coordination/README.md) and the optional [sidebar](docs/sidebar.md) and [snapshot editor](docs/collaboration.md) independently. Keep private identities, full receipts, paths, transcripts and workspace documents outside the repository. Separate scripted transport, native Workers, SDK tests and installed host observations in the candidate report.

| Route | Contents | Check separately |
| --- | --- | --- |
| Test copy link | Soul, one skill and seven reference documents with four sets of expert instructions | Body of every file, host version, agent and project permissions, local Task |
| ZIP | The same instructions, Task 5.3.0, helper CLI, presets, guides and licenses | Archive digest, pinned Task commit, exact file list and any required notices |
| Source checkout | Compatibility tests and the optional summary generator | Identity-capable Core for a bound read |
| Orca plugin | Sidebar, snapshot editor, the coordinator’s instructions and the listing | Full access review as a trusted worker, a live start in a disposable project |

Use a disposable publisher and a clean recipient for the link rehearsal. Check the [setup note](SETUP-NOTE.md). Exclude personal memory, tools, schedules, linked projects, credentials and local paths. Review the sharing scan and all omissions. Leave the public link alone.

1. In **From a link…**, preview a test copy. Import it under a new name. Compare all nine documents with the candidate using the [recipient steps](CLI.md#change-a-recipient-copy-safely). Check the first and last lines if an export is unavailable. A count alone can hide an empty body.
2. In an isolated project use only the approved Task runtime and native Orca Workers. Run the passing and failing CR01 cases without helpers, Monitor or team presets. Record whether the original coordinator wakes and the same Item is reused. Remove no existing runtime.
3. Rehearse the upgrade beside an edited copy. Verify settings, original ownership and successful return to the previous copy. Stop on unexplained changes.
4. Record the candidate commit, ZIP SHA-256, component versions, platforms, outstanding host checks and rollback conditions. Recheck any changed inputs. Tagging, publishing a release and updating the public link each need a separate decision.

## Community catalog

The [Orca directory](https://orca.dev/plugins/add) reads the root manifest of the newest version tag. Prepare an install-only commit with the reviewed source commit as its parent. Use the new directory produced by `python3 -B tools/package_view.py "$STAGE"` (see the [editor checks](docs/collaboration.md)) as the entire root of that commit. Keep the source branch intact. The listing guide becomes the package README.

Redraw the listing pictures when the sidebar changes. They show the real interface with invented data only. Look at each one before you commit it. Playwright must be installed, and `CHROMIUM_PATH` can name an installed Chromium.

```sh
node --experimental-strip-types marketplace/pictures.mjs
```

Run `orca plugin validate . --json`, `orca plugin inspect . --json`, `orca plugin check . --json` and `orca plugin release-entry . --json` in a clean checkout of the package commit. Check the file list, grants and content hash against the staged folder. The tag is `v` plus the `version` in the manifest. Keep the `orca-plugin` topic on the public repository. Use a new version for updates and leave older tags in place.
