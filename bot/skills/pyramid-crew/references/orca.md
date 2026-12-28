# Coordinate a real Orca commitment

Resolve the host's CLI using the installed orchestration skill. In examples replace `orca` with that executable. Read its `skills get orchestration` once and the named references when needed. In a bot use `skills get orca-cli --reference items`. Check feature help on this installation. If unavailable use an ordinary project chat and a concise handoff. Never imply an Item or worker exists without a receipt.

## Match the work to the mechanism

| Need | Choose | Boundary |
| --- | --- | --- |
| Quick answer, preview, sole safe task | Coordinator alone | No dispatch overhead. |
| One commitment the owner will track | Bot Item | State what counts as done and link the outcome, evidence or request. |
| Independent, currently authorized assignments | A Run with supervised workers | Keep the task IDs and workspace receipts for this batch only. |
| A shared contract, one diagnostic transfer or blind reviews | [Ensemble](planning.md#ensemble) or separate supervised briefs | No competing dispatch of the same work. |
| A specialist in a different bot | A scoped question when authorized | Share the minimum approved facts. Count the specialist. A bot handoff never transfers Core ownership. |
| A pending external condition | A bounded native wakeup when requested | Recheck the current external state and candidate on wake. |

## Items and decisions

For a real commitment in a bot, reuse the linked Item or find the existing one by request URL. Create one per deliverable, including a standalone review. Keep graph nodes in Pyramid. Skip Item writes during previews. Example local bot commands, with placeholders supplied by the caller

```sh
orca bot item list --link "$URL"
orca bot item add --title "$OUTCOME" --done-means "$OBSERVABLE_TEST"
orca bot item show "$ITEM"
orca bot item comment "$ITEM" --text "$SAFE_EVIDENCE_SUMMARY"
```

Keep Item comments brief. Include candidate, observed effect, unresolved proof and next owner. Omit guards, raw packets, private paths and unfiltered logs. Link the source or PR when appropriate.

When an owner decision genuinely blocks work, read the current Item version. Put the exact trade-off and all still-open questions in one update. For example

```sh
orca bot item set "$ITEM" --expected-version "$VERSION" --status needs-you --comment "$CONTEXT" --ask "$QUESTION" --option "$A" --option "$B" --recommended 1
```

Recommend the first option only if justified. Do not overwrite another question or infer permission from silence. Re-read on conflict and on reply. Record any separate approval required by Core against the exact current preview. Leave unrelated safe work running.

Use an Orca decision gate only to hold a specific undispatched Orca task. Follow `messaging-and-gates` and local help for `gate-create --task` and `gate-resolve --id`. Resolve with the actual decision. A resolution cannot satisfy a Pyramid audit, change a model route or make a stale task safe.

## Place workers and handle replies

- When the bot lacks a project or targets a different host, read the orchestration `placement-and-remote` reference. Use `host list`, `project setups --environment` and `agent installed` as documented. Match project identity, target host and worktree, then verify the actual base. A matching display name or open panel is insufficient. Respect data boundaries and the requested agent.
- Prefer the canonical project coordinator. If that must be a supervised worker, place it in the existing workspace. The parent bot stays the reporting contact and counts against capacity. If nested coordination is unavailable, that worker executes serially. When a separate review is needed, have the parent bot launch a fresh read-only reviewer after capacity frees. Return observations to the sole project coordinator for routed checks and submission. If no independent seat exists, leave the gate pending.
- Use [dispatch](dispatch.md) for the first safe group. Scope later reads by Run ID. Keep the Item In progress for worker activity and Needs you for a pending owner decision. Follow receipts and end the turn when instructed. Let Orca wake the coordinator. Do not poll for mail or steer via terminals.
- When a worker asks, use `orchestration reply --id <message> --body <answer>` for decisions already in scope. For a new decision keep the worker waiting on the same thread and ask the owner. On wake process the entire batch before acting. A worker should send `ask` and end its turn when blocked, then use `worker_done` once when finished, following the installed guide.
- Use Waiting for external conditions only. When explicitly authorized, use the guide's `automations watch-pr` for a bounded wait, link the returned automation and PR to the Item and record the wake condition. Never enable recurring checks, link accounts or approve a PR by default. On wake fetch current checks and compare the head before using any result.
- Close with `bot item done <n> --note <evidence>` only when the Item's own criterion is met. Keep incomplete work visible. A completed review may report defects. It cannot certify a failed product.

## Ensemble sessions

Use a separate authorized session for each mode. A full preset needs one lead and two members. A separate supervising bot takes a fourth seat. With three seats use a standalone lead, a smaller team or native workers. Never share a checkout for concurrent writes. Use disposable snapshots for tests with side effects. Read-only briefs do not enforce permissions.

The optional kit provides [matching presets](planning.md#ensemble). Check installed agents and preserve user choices. Where available verify local help, select via `orca-ensemble projects --json`, run `orca-ensemble start <project> --team <name> <brief> --wait` and read `orca-ensemble report <lead> --json`. Quote arguments. Never approve on the owner's behalf. Without the CLI use the editor or equivalent native briefs.
