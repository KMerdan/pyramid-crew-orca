import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import type { OrcaWorkerApi, PanelRequestContext } from 'orca/worker'
import type { LaunchRecord, LaunchStore, LocalWorkspace } from './facts.ts'
import type { CrewRequests } from './protocol.ts'
import { createCoreReader } from './server/core.ts'
import { createCli } from './server/orca.ts'
import { createService, type Host } from './server/service.ts'
import { createStarter } from './start/index.ts'

// Orca transpiles this file in memory and keeps its real URL, so the plugin folder is next to it.
const pluginDir = fileURLToPath(new URL('..', import.meta.url))

function hostOf(orca: OrcaWorkerApi): Host {
  return {
    async workspace(): Promise<LocalWorkspace | null> {
      const context = await orca.host.call('workspace.readContext')
      if (!context?.workspaceId) return null
      const { workspaces } = await orca.host.call('workspace.list')
      const row = workspaces.find((one) => one.id === context.workspaceId)
      const named = { name: context.displayName, branch: context.branch }
      // Orca leaves out workspaces of other paired computers.
      if (!row) return { id: context.workspaceId, ...named, path: '', isLocal: false }
      // Plugins get "identity:…" for a worktree. The CLI's rows and its id: selector use project and path.
      const id = row.kind === 'worktree' && row.projectId ? `${row.projectId}::${row.path}` : row.id
      return { id, ...named, path: row.path, isLocal: row.hostId === 'local' || (row.hostId === null && row.kind === 'folder') }
    },
    focusTerminal: async (terminalId) => (await orca.host.call('terminal.focus', { terminalId })).focused,
    openWorkspace: async (workspaceId) => (await orca.host.call('workspace.open', { workspaceId })).opened,
    changed: (at) => orca.panels.post('crew.changed', { at }),
  }
}

/** One key per launch, so a late status and a dismissal never overwrite each other's list. */
function storeOf(orca: OrcaWorkerApi): LaunchStore {
  return {
    async list() {
      const { keys } = await orca.host.call('storage.keys')
      const found = await Promise.all(keys.filter((key) => key.startsWith('launch:'))
        .map(async (key) => (await orca.host.call('storage.get', { key })).value))
      return found.filter((value) => value !== null) as unknown as LaunchRecord[]
    },
    async put(record) { await orca.host.call('storage.set', { key: `launch:${record.id}`, value: { ...record } }) },
  }
}

let stop: (() => void) | undefined
export function deactivate() { stop?.() }

export default function activate(orca: OrcaWorkerApi) {
  const service = createService({
    host: hostOf(orca), cli: createCli(), store: storeOf(orca), createStarter,
    readCore: createCoreReader({
      pluginDir, home: homedir(), env: process.env,
      async settings() {
        const { settings } = await orca.host.call('settings.get')
        const text = (key: string) => typeof settings[key] === 'string' ? settings[key].trim() : ''
        return { coreRuntime: text('coreRuntime'), pythonPath: text('pythonPath') }
      },
    }),
    skillDir: fileURLToPath(new URL('../bot/skills/pyramid-crew', import.meta.url)),
    now: Date.now,
  })
  stop = service.stop

  function answer<K extends keyof CrewRequests>(name: K, handler: (input: unknown) => Promise<CrewRequests[K]['output']>) {
    orca.panels.handle(name as string, async (input: unknown, { panel }: PanelRequestContext) => {
      if (panel.surface !== 'panel' || panel.contributionId !== 'team') throw failure('not_permitted')
      try {
        return await handler(input)
      } catch {
        // The cause can name files, so neither the panel nor the log gets it.
        orca.log(`${name} failed`)
        throw failure('action_failed')
      }
    })
  }
  answer('crew.board', service.board)
  answer('crew.open', service.open)
  answer('crew.agents', service.agents)
  answer('crew.proposal', service.proposal)
  answer('crew.dismiss', service.dismiss)
  answer('crew.launch', service.launch)

  orca.events.on('agent.status.changed', service.changed)
  orca.events.on('workspace.changed', service.changed)
}

const failure = (code: string) => Object.assign(new Error('Crew could not answer.'), { code })
