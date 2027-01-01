// A stand-in for window.orca. It answers from sample boards, records every
// request, and can hold, lose or refuse an answer. Never packaged.
import type { CrewRequests } from '../panel/protocol.ts'
import { agents, launched, proposal, scenes } from './sample.ts'

type Name = keyof CrewRequests
type Listener = (payload: unknown) => void

const query = new URLSearchParams(location.search)
const themes = {
  light: { background: '#fff', foreground: '#0a0a0a', 'muted-foreground': '#737373', border: '#e5e5e5' },
  dark: { background: '#0a0a0a', foreground: '#fafafa', 'muted-foreground': '#a1a1a1', border: 'rgb(255 255 255 / .07)' },
}
const listeners = new Map<string, Set<Listener>>()
const on = (event: string, listener: Listener) => {
  const set = listeners.get(event) ?? new Set()
  listeners.set(event, set.add(listener))
  // Orca sends the current workspace to every new subscriber.
  if (event === 'workspace.changed') setTimeout(() => listener({ context: sim.context }))
  return { dispose: () => set.delete(listener) }
}

const store: Record<string, unknown> = { 'panel.language': query.get('lang') ?? 'ja' }
const waiting = new Map<Name, (() => void)[]>()

const sim = {
  context: { workspaceId: 'ws-a', displayName: 'CSV取り込み', branch: 'feature/csv-import', terminals: [] } as { workspaceId: string } | null,
  store,
  calls: [] as { name: Name; input: unknown }[],
  held: new Set<Name>(),
  answers: {
    'crew.board': () => scenes[query.get('scene') ?? 'working'](),
    'crew.agents': () => ({ agents }),
    'crew.proposal': ({ slots }) => proposal(slots),
    'crew.launch': () => launched,
    'crew.open': () => ({ shown: 'terminal' }),
    'crew.dismiss': () => ({ dismissed: true }),
  } as { [K in Name]: (input: CrewRequests[K]['input']) => unknown },
  count: (name: Name) => sim.calls.filter((call) => call.name === name).length,
  /** Lets every held answer of this name go, whatever happened since. */
  release(name: Name) {
    sim.held.delete(name)
    for (const go of waiting.get(name) ?? []) go()
    waiting.delete(name)
  },
  emit(event: string, payload: unknown) {
    for (const listener of listeners.get(event) ?? []) listener(payload)
  },
  workspace(id: string | null) {
    sim.context = id === null ? null : { workspaceId: id, displayName: id, branch: 'main', terminals: [] } as never
    sim.emit('workspace.changed', { context: sim.context })
  },
  theme(name: keyof typeof themes) {
    document.documentElement.className = name
    for (const [key, value] of Object.entries(themes[name])) document.documentElement.style.setProperty(`--orca-${key}`, value)
  },
}

Object.assign(window, {
  sim,
  orca: {
    on,
    storage: { get: async (key: string) => store[key] ?? null, set: async (key: string, value: unknown) => { store[key] = value } },
    plugin: {
      on,
      async request(name: Name, input: never) {
        sim.calls.push({ name, input })
        // The answer is fixed when it is asked for, like a worker that is already reading.
        const answer = (() => {
          try { return { value: JSON.stringify(sim.answers[name](input)) } } catch (error) { return { error } }
        })()
        // An aborted request still answers here: the panel must cope without the host's help.
        if (sim.held.has(name)) await new Promise<void>((go) => waiting.set(name, [...(waiting.get(name) ?? []), go]))
        else await new Promise((go) => setTimeout(go, Number(query.get('delay') ?? 0)))
        if ('error' in answer) throw answer.error
        return JSON.parse(answer.value!)
      },
    },
  },
})
sim.theme(query.get('theme') === 'light' ? 'light' : 'dark')
