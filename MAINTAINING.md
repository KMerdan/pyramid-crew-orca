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

## Publish a clean copy

Compare the source with the standalone publisher in **Bot settings**. Keep only the template's Soul and one skill. Include no personal memory, linked projects, tools, schedules or local paths. Check the [setup note](SETUP-NOTE.md). Only the Soul and eight Markdown skill files travel through the link. Review the safety scan and all omissions. Use **Sharing → Share a copy → Update link** for the existing publisher. Never give recipients access to the publisher's machine.

Open **From a link…** and check the name, one skill with eight files, all four team briefs, and no accounts, tools or memory. Read the first and last line of every file in the recipient preview. A file count can include a name without its body. Keep the full skill within the tested preview budget. Exit the preview. Tag the reviewed commit, attach the checked ZIP to its GitHub release and record any changes to existing installations in the release notes.
