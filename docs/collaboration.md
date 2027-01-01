# Crew snapshot editor

This page is about the `.crew.json` editor. For the live view of a team and for starting one, see the [sidebar guide](sidebar.md#english). Both come with the same plugin, and the editor works as before.

The optional [Orca editor](../orca-plugin.json) displays a private `.crew.json` file in a worktree tab. The coordinator and active contributors appear beside the brief, task board, decision, handoff and file assignments. Switch between Japanese and English or reload the open document without writing to it. In **Continue in the original chat**, focus the read-only note to select the handoff. Choose the named chat in Orca and check the Run before replying.

The Bot, portable ZIP, Monitor and Monitor sidebar work independently. Without editor approval, continue in the original chat using the [native workflow](../bot/skills/pyramid-crew/references/orca.md). Closing the editor stops observation. The editor itself has no worker, model execution, mail access, network, clipboard write, storage or task controls.

## Install the editor

Open [Pyramid Crew on Orca](https://orca.dev/plugins/kmerdan/pyramid-crew-orca) on desktop 1.4.328 or later. Check the publisher and plugin key `kmerdan.pyramid-crew-view` before approving the plugin. Disable any older local copy first. From version 0.4.0 the plugin also contains the sidebar, which runs as a trusted worker and asks for [more access](../README.en.md#access). Version 0.3.0 contains only the editor. The generator below lives in the [source checkout](https://github.com/KMerdan/pyramid-crew-orca/tree/main).

## Sources and limits

Source check against Orca 1.4.328, host API 1.11. The editor uses one capability, `workspace:read`. The other capabilities in the manifest belong to the sidebar. Review its full grant via `orca plugin inspect "$STAGE" --json` before considering local installation. The host can supply workspace details and terminal metadata. The editor uses the focused workspace ID only. It receives the complete contents of any matching document you open. Keep the file private and free of credentials, raw identifiers, transcripts and paths.

| Display | Source and access | When to refresh and what can be missing |
| --- | --- | --- |
| Worktree and candidate | Editor document with a digest of the local Orca workspace ID. `workspace.readContext` checks focus. The helper checks the original Core identity and uses the coordinator's candidate digest. | Opening, changing workspace or document, and manual reload clear old results before reading. Unknown focus, mismatched ID, denied access or a failed read hides the board. |
| Participants | The coordinator names actual contributors for selected nodes. Direct `agents.list` and `agent.status.changed` require `agent:read`, which this editor does not use. | Refresh the briefing when someone joins, leaves or reports. A terminal's `done` state says nothing about audit success. No briefing means unknown membership. |
| Brief | The coordinator summarizes the agreed goal and acceptance criteria from the Item or original conversation. | Refresh after a scope change. Unconfirmed goal or criteria display as unknown. |
| Run, Task and Dispatch | The original coordinator checks local Run tasks and the latest Dispatch, then supplies aliases for this candidate. The editor API has no Run or Dispatch method. | Refresh at assignment, cancellation and return. A missing alias stays unknown. Never join by task title. |
| Task board and audit | Guarded Core `inspect --node`, `--status NODE` and `--summary` supply execution, verification, joint gate, proof gap, lifecycle and closure readiness. | Rebuild after every transition. Missing Core identity, inconsistent facts or a changed binding stop export. A reported member, a verified node and a completed intent have distinct meanings. |
| Plan approval | The coordinator records this round's decision and its source. | Refresh after a real decision. Absence means unknown. A displayed approval grants no authority. |
| Team board | The coordinator checks unanswered questions in the owning Run and provides only the relevant question, conclusion and next handoff. | Refresh on question, reply or reassignment. A missing next owner stays unconfirmed. No question text means no supplied question, without asserting an empty inbox. |
| File claims | Core reports whether an owner is recorded on the selected node. The coordinator provides a separate, redacted work scope. | Refresh after claim, pause, change of scope or handoff. An absent scope stays unknown. No file locks or new leases are created. |

Reload rereads the document. A new export is needed to observe changed Core or Run facts. After 15 minutes from the older observation the editor labels the snapshot stale and suppresses the next assignment. This display interval never changes a lease. The editor cannot verify the current Git contents, authenticate a JSON file or navigate to a chat. Use only coordinator-approved documents. Reconcile changes in the original chat even inside the 15-minute window.

## Prepare a private snapshot

Use a local Git worktree, the trusted Core 5.4 runtime with identity and rule inspection, and the original owner's authorized `inspect --identity` JSON. Follow [Core binding precautions](../CLI.md). A changed claim may require owner review. Never replace a refused prior with one taken from a copy. Keep private inputs and generated documents outside tracked files and `.pyramid/`.

Set `PROJECT` to the original canonical absolute path, `RUNTIME` to the bound plugin or pin, `PRIOR` to the existing identity file and `CANDIDATE` to the verified 12–64 character lowercase hexadecimal digest. Repeat `--node` for each selected task and gate, up to 16. Run from the Crew source checkout.

```sh
orca worktree show --worktree "path:$PROJECT" --json |
  python3 -B crew_view.py --project "$PROJECT" --runtime "$RUNTIME" --prior "$PRIOR" \
    --worktree-stdin --candidate "$CANDIDATE" --node TASK-101
```

Keep the CLI output local. The generator checks the host and original path, then hashes the path-free `address.worktree` identity Orca exposes to the sandbox. Regenerate older snapshots made with a raw path-based ID. A missing identity or a different worktree stops the export.

This prints a Core-only document. To include team information, take its `basis` and prepare an approved [summary](../schemas/collaboration.schema.json) in a separate private JSON file. The following example uses placeholders. Set the actual UTC observation time, check all aliases against this round and remove any private detail. Use `null` or an empty list for unknown facts.

```json
{
  "basis": "<basis of this observation>",
  "as_of": "<YYYY-MM-DDTHH:MM:SSZ>",
  "chat": "Import review",
  "run": "Retry check",
  "goal": "Resume a stopped import.",
  "criteria": ["All 100 IDs match exactly once."],
  "members": [
    {"name": "Reviewer", "role": "Independent check", "state": "reported",
     "node": "TASK-101", "task": "Verify output", "dispatch": "Attempt 1"}
  ],
  "approval": {"status": "approved", "decision": "Use an isolated project.", "source": "User request"},
  "handoff": {"from": "Reviewer", "to": "Orchestrator", "action": "Compare the output with Core."},
  "question": null,
  "conclusion": "The check found a duplicate ID.",
  "scope": [{"node": "TASK-101", "label": "Read-only output review"}]
}
```

Use `Orchestrator`, `You` or an exact contributor alias for handoffs. Add `--summary "$SUMMARY"` to the command above and save successful stdout as a **new** private `.crew.json` document. The helper never modifies a file itself. It rejects a mismatched basis, unexpected fields and oversized input. The coordinator remains responsible for redaction. A basis binds this worktree, Core head, selected nodes and supplied candidate. It conveys no permission and cannot prove a Run belongs to a project.

With the approved plugin enabled in Orca desktop, open the file in the corresponding worktree and choose **Pyramid Crew**. The isolated frame requires desktop support. To roll back, close the tab and disable the plugin. This also removes the sidebar. Running teams continue. Existing native chats, identities and assignments remain with their owners.

## Reproduce the checks

From a trusted Crew checkout, set `PYRAMID_REPO` to a full local Core checkout containing the [reviewed revision](../tests/test_core_profiles.py).

```sh
python3 -B -m unittest discover -s tests -p test_crew_view.py -v
STAGE="$(mktemp -d)/editor"
python3 -B tools/package_view.py "$STAGE"
orca plugin validate "$STAGE" --json
orca plugin inspect "$STAGE" --json
orca plugin check "$STAGE" --json
orca plugin test . --json
```

For the optional browser checks, make Playwright, its Chromium build and axe-core available to Node 22+ in a development environment. Use `NODE_PATH` for a separate dependency directory. Set `CREW_SHOTS` to a disposable absolute directory to save captures.

```sh
CREW_BROWSER=1 python3 -B -m unittest discover -s tests -p test_crew_view.py -v
```

This creates two linked Git worktrees in an isolated clone with duplicate task IDs and distinct candidates. It compares all temporary file contents and metadata, rejects crossed inputs, delays A while loading B, disconnects the frame, restores A and injects a late B read. It checks both tasks again without an editor or Monitor. Orca SDK tests use its stand-in host. Chromium exercises the real editor files with simulated frame events. Neither qualifies a live Orca installation, a native tab switch or a Monitor service outage.
