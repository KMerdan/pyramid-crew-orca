// Answers the panel's requests. Every answer is for the workspace focused when it leaves.
import type { CoreReading, LaunchRecord, LaunchStore, LocalWorkspace, OrcaCli, StarterDeps } from '../facts.ts'
import type { Board, CrewRequests, LaunchReply, Proposal, Refusal } from '../protocol.ts'
import type { Starter } from '../start/index.ts'
import { reduceBoard, teamsOf, type Place } from './board.ts'
import type { BoardFacts, BoardReading } from './core.ts'
import { readOrca } from './readings.ts'

export interface Host {
  /** The focused workspace, resolved now. Its id is the CLI's. */
  workspace(): Promise<LocalWorkspace | null>
  focusTerminal(id: string): Promise<boolean>
  openWorkspace(id: string): Promise<boolean>
  /** Tells open panels that something may have changed. */
  changed(at: number): void
}

export interface ServiceDeps {
  host: Host
  cli: OrcaCli
  readCore(root: string, slots: number): Promise<BoardReading>
  store: LaunchStore
  pluginDir: string
  now(): number
  createStarter(deps: StarterDeps): Starter
  burstMs?: number
}

const SLOTS = 3
const refused = (code: Refusal['code']): Refusal => ({ status: 'refused', code, nodes: [] })

class FocusMoved extends Error {}

export function createService(deps: ServiceDeps) {
  const { host, cli, readCore, store, now, burstMs = 1000 } = deps
  const started = new Set<string>()
  let shared: { id: string; result: ReturnType<typeof load> } | null = null
  let shown: { id: string; places: Map<string, Place> } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  /** One burst is one message. A read that began before the change no longer serves new callers. */
  function changed() {
    shared = null
    timer ??= setTimeout(() => {
      timer = undefined
      host.changed(now())
    }, burstMs)
  }

  async function load(workspace: LocalWorkspace) {
    if (!workspace.isLocal) return reduceBoard({ workspace, core: { state: 'none' }, orca: null, launches: [], started, now: now() })
    const launches = await store.list()
    const [core, orca] = await Promise.all([readCore(workspace.path, SLOTS), readOrca(cli, workspace, launches)])
    return reduceBoard({ workspace, core, orca, launches, started, now: now() })
  }

  function read(workspace: LocalWorkspace) {
    if (shared?.id === workspace.id) return shared.result
    const entry = { id: workspace.id, result: load(workspace) }
    shared = entry
    const done = () => { if (shared === entry) shared = null }
    entry.result.then(done, done)
    return entry.result
  }

  async function board(): Promise<Board> {
    let workspace = await host.workspace()
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!workspace) return reduceBoard({ workspace, core: { state: 'none' }, orca: null, launches: [], started, now: now() }).board
      const result = await read(workspace)
      const after = await host.workspace()
      if (after?.id === workspace.id) {
        shown = { id: workspace.id, places: result.places }
        return result.board
      }
      workspace = after   // the owner switched while this was read
    }
    throw new FocusMoved()
  }

  async function teamRunning(workspace: LocalWorkspace, core: CoreReading) {
    try {
      const launches = await store.list()
      const orca = await readOrca(cli, workspace, launches)
      // The starter hands back what readCore gave it.
      const facts = core.state === 'ready' ? core.facts as BoardFacts : null
      return orca.problems.length > 0 || teamsOf(workspace, orca, launches, started, facts, now()).some((team) => team.state !== 'settled')
    } catch {
      return true
    }
  }

  const starter = deps.createStarter({
    cli, readCore, pluginDir: deps.pluginDir, now, teamRunning,
    store: {
      list: () => store.list(),
      async put(record) {
        // The starter writes this right before it launches, so here is the last moment to stop.
        if (record.status === 'starting') {
          if ((await host.workspace())?.id !== record.workspaceId) throw new FocusMoved()
          started.add(record.id)
        }
        try {
          await store.put(record)
        } finally {
          // The launch has ended. If this write failed, the "starting" record must become the owner's to settle.
          if (record.status !== 'starting') started.delete(record.id)
          changed()
        }
      },
    },
  })

  /** What both team requests need first. */
  async function target(): Promise<LocalWorkspace | Refusal> {
    const workspace = await host.workspace()
    return !workspace ? refused('no-workspace') : workspace.isLocal ? workspace : refused('remote-workspace')
  }

  return {
    board,
    changed,

    async open(input: unknown): Promise<CrewRequests['crew.open']['output']> {
      const key = (input as { key?: unknown } | null)?.key
      const workspace = await host.workspace()
      if (typeof key !== 'string' || !workspace) return { shown: null }
      const places = shown?.id === workspace.id ? shown.places : (await read(workspace)).places
      const place = places.get(key)
      if (!place) return { shown: null }
      if (place.terminal && await host.focusTerminal(place.terminal).catch(() => false)) return { shown: 'terminal' }
      // No supported call brings up one chat. Its workspace is the closest Orca offers.
      return { shown: await host.openWorkspace(place.workspace).catch(() => false) ? 'workspace' : null }
    },

    async agents() { return { agents: await starter.agents() } },

    async proposal(input: unknown): Promise<Proposal | Refusal> {
      const slots = (input as { slots?: unknown } | null)?.slots
      if (!Number.isInteger(slots)) return refused('invalid')
      const workspace = await target()
      if ('status' in workspace) return workspace
      const proposal = await starter.propose(workspace, slots as number)
      return (await host.workspace())?.id === workspace.id ? proposal : refused('stale')
    },

    async launch(input: unknown): Promise<LaunchReply> {
      const { proposalId, slots, agent, model } = (input ?? {}) as Record<string, unknown>
      if (typeof proposalId !== 'string' || !Number.isInteger(slots) || typeof agent !== 'string'
        || (model !== null && typeof model !== 'string')) return refused('invalid')
      const workspace = await target()
      if ('status' in workspace) return workspace
      try {
        // A launch that happened is always reported, also when the owner has moved on since.
        return await starter.launch(workspace, { proposalId, slots, agent, model } as CrewRequests['crew.launch']['input'])
      } catch (error) {
        if (error instanceof FocusMoved) return refused('stale')
        throw error
      }
    },

    async dismiss(input: unknown): Promise<{ dismissed: boolean }> {
      const launchId = (input as { launchId?: unknown } | null)?.launchId
      const workspace = await host.workspace()
      if (!workspace?.isLocal) return { dismissed: false }
      const launches = await store.list()
      const record = launches.find((one: LaunchRecord) => one.id === launchId && one.workspaceId === workspace.id)
      if (!record) return { dismissed: false }
      // Look again: somebody can have started to work since the panel was drawn.
      const orca = await readOrca(cli, workspace, launches)
      const team = teamsOf(workspace, orca, launches, started, null, now()).find((one) => one.launchId === record.id)
      if (!team?.dismissable) return { dismissed: false }
      await store.put({ ...record, status: 'dismissed' })
      changed()
      return { dismissed: true }
    },

    stop() { clearTimeout(timer) },
  }
}
