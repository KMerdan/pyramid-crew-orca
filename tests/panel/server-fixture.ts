// Synthetic Orca replies with the field names and states of Orca 1.4.329. No real text.
import { OrcaCliError, type LaunchRecord, type LocalWorkspace, type OrcaCli } from '../../panel/facts.ts'
import type { TaskRow } from '../../panel/protocol.ts'
import type { BoardFacts, BoardReading } from '../../panel/server/core.ts'

export const NOW = Date.parse('2027-01-01T04:00:00Z')
export const hex = (n: number | string) => String(n).padStart(12, '0')
export const HERE = 'repo::/Users/someone/here'
export const CHILD = 'repo::/Users/someone/child'
export const AWAY = 'repo::/Users/someone/away'
export const workspace = (id = HERE): LocalWorkspace => ({ id, name: id.split('/').pop()!, branch: 'main', path: id.split('::')[1], isLocal: true })

export const run = (n: number, objective = 'Goal') => ({
  id: `run_${hex(n)}`, objective, coordinator_handle: null, legacy: 0, created_at: `2027-01-01T0${n}:00:00Z`,
})
export function worker(n: number, options: {
  run?: number; task?: number; at?: string; state?: string; dispatch?: string; live?: string; model?: string; handle?: string
} = {}) {
  const { run: owner = 1, task = n, at = HERE, state = 'ready', dispatch = state === 'succeeded' ? 'completed' : 'dispatched',
    live = state === 'succeeded' ? 'exited' : 'live', model = 'model-a', handle = `structworker_${n}` } = options
  const ids = { dispatchId: `ctx_${hex(n)}`, taskId: `task_${hex(task)}`, runId: `run_${hex(owner)}` }
  return {
    ...ids, workerState: state, dispatchStatus: dispatch, agentTerminalHandle: handle, terminalState: 'active',
    resource: { worktreeId: at, endpointIncarnation: `structured:session-${n}` },
    projection: { ...ids, provider: { id: 'codex', model }, workspace: { id: at }, liveness: { verdict: live } },
  }
}
export const task = (n: number, status = 'dispatched', options: { title?: string; line?: string; done?: string; dispatch?: number } = {}) => ({
  id: `task_${hex(n)}`, run_id: 'x', task_title: options.title ?? `Task ${n}`, display_name: '', spec: `${options.line ?? 'SECRET-LINE'}\nSECRET-SPEC [seat:tracer]`, status,
  created_at: '2027-01-01 03:00:00', completed_at: options.done ?? null,
  ...status === 'dispatched' ? { dispatch_id: `ctx_${hex(options.dispatch ?? n)}` } : {},
})
export const question = (n: number, dispatch: number, options: { task?: number; run?: number; text?: string } = {}) => ({
  id: `msg_${hex(n)}`, run_id: `run_${hex(options.run ?? 1)}`, type: 'question', question_status: 'pending',
  from_handle: `dispatch:ctx_${hex(dispatch)}`, to_handle: 'run:x', body: 'body', created_at: '2027-01-01T03:30:00Z',
  payload: JSON.stringify({ taskId: `task_${hex(options.task ?? dispatch)}`, dispatchId: `ctx_${hex(dispatch)}`, question: options.text ?? 'Which one?' }),
})
export const agent = (session: string, state = 'working', options: { at?: string; updated?: string; title?: string } = {}) => ({
  orcaSessionId: session, kind: 'chat', agent: 'claude', state, worktreeId: options.at ?? HERE, title: options.title ?? 'Chat',
  lastAssistantMessage: 'SECRET-MESSAGE', updatedAt: Date.parse(options.updated ?? '2027-01-01T03:45:00Z'),
})
export const place = (id: string, parent: string | null = null) => ({ worktreeId: id, parentWorktreeId: parent, path: id.split('::')[1], hostId: 'local' })

export interface World {
  runs: ReturnType<typeof run>[]
  workers: ReturnType<typeof worker>[]
  tasks: Record<number, ReturnType<typeof task>[]>
  questions: Record<number, ReturnType<typeof question>[]>
  agents: ReturnType<typeof agent>[]
  places: ReturnType<typeof place>[]
  /** Latest dispatch by task, when task-list does not name it. */
  latest: Record<number, { dispatch: number; status?: string }>
  waits: number[]
  /** Who made the dispatches of a task, when not the coordinator. */
  creators: Record<number, string | null>
  /** Commands that fail, by the start of their arguments. */
  fail: Record<string, string>
}
export const world = (change: Partial<World> = {}): World => ({
  runs: [run(1)], workers: [], tasks: {}, questions: {}, agents: [agent('boss')], latest: {}, creators: {}, waits: [], fail: {},
  places: [place(HERE), place(CHILD, HERE), place(AWAY)], ...change,
})

export function orca(now: World) {
  const calls: string[] = []
  const cli: OrcaCli = async (args) => {
    const line = args.join(' ')
    calls.push(line)
    for (const [start, code] of Object.entries(now.fail)) if (line.startsWith(start)) throw new OrcaCliError(code)
    const id = (flag: string) => args[args.indexOf(flag) + 1]
    const number = (flag: string) => Number(id(flag).split('_')[1])
    switch (args.slice(0, 2).join(' ')) {
      case 'orchestration run-list': return { runs: [...now.runs, { ...run(9), id: 'run_unbound' }], nextCursor: null }
      case 'orchestration worker-list': return { workers: now.workers, page: { hasMore: false, nextCursor: null }, scope: { source: 'all' } }
      case 'worktree ps': return { worktrees: now.places, truncated: false }
      case 'agent list': return { agents: now.agents, truncated: false }
      case 'orchestration task-list': return { runId: id('--run'), tasks: now.tasks[number('--run')] ?? [] }
      case 'orchestration inbox': return { messages: now.questions[number('--run')] ?? [], count: 0 }
      case 'orchestration dispatch-show': {
        const n = number('--task')
        const row = now.workers.find((one) => one.taskId === id('--task'))
        const latest = now.latest[n] ?? { dispatch: Number(row?.dispatchId.split('_')[1] ?? n) }
        return { dispatch: { id: `ctx_${hex(latest.dispatch)}`, task_id: id('--task'), run_id: row?.runId ?? 'run_' + hex(1),
          status: latest.status ?? 'dispatched', creator_orca_session_id: n in now.creators ? now.creators[n] : 'boss', dispatched_at: '2027-01-01 03:10:00' } }
      }
      case 'orchestration worker-show': return { dispatch: { dispatchedAt: '2027-01-01 03:10:00' },
        observation: { agentWait: now.waits.includes(number('--dispatch')) ? { reason: 'SECRET-PROMPT' } : null } }
    }
    throw new Error('unexpected command ' + args.slice(0, 2).join(' '))
  }
  return { cli, calls }
}

export const LAUNCH = 'abcdef012345'
export const launch = (change: Partial<LaunchRecord> = {}): LaunchRecord => ({
  id: LAUNCH, workspaceId: HERE, planId: 'PLAN-001', proposalId: 'p', nodes: ['TASK-1'], agent: 'claude', model: 'opus',
  status: 'launched', sessionId: 'boss', at: NOW - 3_600_000, ...change,
})

export const row = (id: string, state: TaskRow['state'], change: Partial<TaskRow> = {}): TaskRow => ({
  id, title: id, kind: 'implementation', stage: 'execute', state, gate: false, claimed: state === 'working' || state === 'paused', ...change,
})
export const core = (change: Partial<BoardFacts> = {}): BoardReading => ({ state: 'ready', facts: {
  root: '/Users/someone/here', runtime: '/Users/someone/runtime',
  context: { id: 'CTX-SECRET', planId: 'PLAN-001', planRevision: 1, graphVersion: 1 },
  lifecycle: 'active', title: 'Plan', goal: 'Goal', progress: { implemented: 0, executable: 1, verified: 0, primary: 1 },
  tasks: [], groups: [], serial: [], pendingAudits: [], closureReady: false, blockers: [], onHold: [], checkable: [], verified: [], gates: [],
  models: { host: 'claude', roles: { plan: 'a', execute: 'b', check: 'c', advise: 'd' } }, ...change,
} })
