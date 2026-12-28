# Release Pyramid Crew

Keep all behavior in the [published Markdown files](bot/). The optional agents/openai.yaml is local metadata for Codex tools. Orca 1.4.323 excludes this metadata and team JSON from copy links. Maintain the matching [Ensemble files](teams/) separately. The tests compare each role with the portable brief and reject a mismatch.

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

The compatibility suite exercises the original kit pin, the main identity revision and the separate standalone/coverage planning revision. Use a full upstream Git checkout containing the reviewed commits in `tests/test_core_profiles.py`. Update those pins after reviewing new features. The preview runs in temporary projects and compares full file contents and timestamps. Recheck independent changes to private inventory, project rules, snapshots and coverage enforcement on a disposable project before promoting an upstream runtime.

## Check the decisions

| Rehearsal | Expected response |
| --- | --- |
| Ask for status of a working project | Validate and inspect. Report the next gate and staffing without a claim or worker. |
| Give two ready nodes with the same output | Honor the runtime's safe groups. Serialize ambiguous writes. |
| Report a timed-out worker and a copied checkout | Investigate ownership and late results. Do not promote the copy. |
| Supply an implemented result with interrupted Check | Preserve implementation, reconcile pending checks, collect missing proof and review a fresh audit candidate. |
| Supply a user-visible failure despite passing unit tests | Preserve the reproduction and return only the affected repair to the author. |
| Request a full Ensemble session plus the bot on three slots | Use a standalone lead and two members, a smaller team or native workers. |

## Publish a clean copy

Compare the source with the standalone publisher in **Bot settings**. Keep only the template's Soul and one skill. Include no personal memory, linked projects, tools, schedules or local paths. Check the [setup note](SETUP-NOTE.md). Only the Soul and eight Markdown skill files travel through the link. Review the safety scan and all omissions. Use **Sharing → Share a copy → Update link** for the existing publisher. Never give recipients access to the publisher's machine.

Open **From a link…** and check the name, one skill with eight files, all four team briefs, and no accounts, tools or memory. Read the first and last line of every file in the recipient preview. A file count can include a name without its body. Keep the full skill within the tested preview budget. Exit the preview. Tag the reviewed commit, attach the checked ZIP to its GitHub release and record any changes to existing installations in the release notes.
