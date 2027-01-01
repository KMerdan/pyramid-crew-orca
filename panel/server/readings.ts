// Turns Orca's replies into the few fields the board uses. Reading here never consumes mail.
import { OrcaCliError, launchIdPattern, seatPattern, type LaunchRecord, type LocalWorkspace, type OrcaCli } from '../facts.ts'
import type { Member, Problem, SeatName } from '../protocol.ts'

type Row = Record<string, any>

export interface RunRow { id: string; objective: string; createdAt: number | null }
export interface WorkerRow {
  dispatch: string
  task: string
  run: string
  /** The CLI's own workspace ID, or null when Orca's two records of it differ. */
  workspace: string | null
  session: string | null
  terminal: string | null
  agent: string | null
  model: string | null
  state: Member['state']
}
/** A worker's seat as the coordinator tagged it. The node is not yet checked against the plan. */
export interface SeatTag { seat: SeatName; node: string | null }
export interface TaskRecord { id: string; title: string; name: string; seat: SeatTag | null; status: string; dispatch: string | null; createdAt: number | null; completedAt: number | null }
export interface DispatchRecord { id: string; task: string; creator: string | null; status: string; at: number | null }
export interface QuestionRow { id: string; dispatch: string | null; task: string | null; text: string; askedAt: number | null }
export interface AgentRow { session: string; agent: string | null; state: 'working' | 'blocked' | 'waiting' | 'done'; workspace: string; title: string; updatedAt: number }

export interface Link { link: 'launched' | 'workers'; launch?: LaunchRecord }

export interface RunDetail {
  /** Session of the coordinator, from the dispatches it made. null when no reply names one. */
  creator: string | null
  tasks: TaskRecord[] | null
  questions: QuestionRow[] | null
  /** By task. null when the read failed. */
  dispatches: Map<string, DispatchRecord | null>
  /** By dispatch. Whether a person must answer a prompt in that worker. */
  waits: Map<string, { waiting: boolean | null; since: number | null }>
}

/** null always means "could not be read", never "none". */
export interface OrcaReading {
  runs: RunRow[] | null
  workers: WorkerRow[] | null
  /** This workspace and its direct children, as the CLI names them. */
  family: Set<string> | null
  agents: AgentRow[] | null
  /** The Runs of this workspace. */
  links: Map<string, Link>
  details: Map<string, RunDetail>
  problems: Problem[]
}

/** Orca writes UTC both as ISO text and as SQLite's "YYYY-MM-DD HH:MM:SS". */
export function instant(value: unknown): number | null {
  if (typeof value !== 'string') return null
  const time = Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value) ? value.replace(' ', 'T') + 'Z' : value)
  return Number.isFinite(time) ? time : null
}

const session = (value: unknown, prefix: string) =>
  typeof value === 'string' && value.startsWith(prefix) ? value.slice(prefix.length) : null

/** Orca's supervision states, its dispatch status and the process itself must agree. */
export function workerState(worker: string, dispatch: string, liveness: string | undefined): Member['state'] {
  const failed = worker === 'failed' || dispatch === 'failed' || dispatch === 'circuit_broken'
  const done = worker === 'succeeded' || dispatch === 'completed'
  if (failed) return done ? 'unknown' : 'failed'
  if (worker === 'stopped' || worker === 'abandoned') return 'lost'
  if (done) return 'reported'
  if (worker === 'starting') return 'starting'
  if (worker !== 'ready' && worker !== 'unsupervised') return 'unknown'
  return liveness === 'live' ? 'working' : liveness === 'exited' ? 'lost' : 'unknown'
}

export function workerRow(row: Row): WorkerRow {
  const { resource, projection } = row
  const workspace = projection?.workspace?.id ?? resource?.worktreeId ?? null
  const agree = (!resource?.worktreeId || resource.worktreeId === workspace)
    && (projection?.runId ?? row.runId) === row.runId && (projection?.taskId ?? row.taskId) === row.taskId
  const handle = typeof row.agentTerminalHandle === 'string' ? row.agentTerminalHandle : null
  return {
    dispatch: row.dispatchId, task: row.taskId, run: row.runId,
    workspace: agree ? workspace : null,
    session: session(resource?.endpointIncarnation, 'structured:'),
    terminal: handle?.startsWith('term_') ? handle : null,
    agent: projection?.provider?.id ?? null, model: projection?.provider?.model ?? null,
    state: workerState(row.workerState, row.dispatchStatus, projection?.liveness?.verdict),
  }
}

export function questionRow(row: Row): QuestionRow {
  let payload = row.payload
  if (typeof payload === 'string') { try { payload = JSON.parse(payload) } catch { payload = null } }
  const sender = session(row.from_handle, 'dispatch:')
  const dispatch = typeof payload?.dispatchId === 'string' ? payload.dispatchId : null
  return {
    id: row.id, dispatch: sender && dispatch && sender !== dispatch ? null : dispatch,
    task: typeof payload?.taskId === 'string' ? payload.taskId : null,
    text: typeof payload?.question === 'string' ? payload.question : String(row.body ?? ''),
    askedAt: instant(row.created_at),
  }
}

const SEATS: Record<Exclude<SeatName, 'coordinator'>, true> = {
  builder: true, architect: true, verifier: true, reproducer: true, tracer: true, behavior: true, integration: true,
}

// A title can quote another tag before its own.
const SEAT_AT_END = new RegExp(seatPattern.source + '\\s*$')

/** Coordinators often give a task its own title, so the task's first line counts too. */
export function seatOf(row: Row): SeatTag | null {
  const first = typeof row.spec === 'string' ? row.spec.split('\n', 1)[0] : ''
  for (const text of [row.task_title, row.display_name, first]) {
    const [, seat, node] = String(text ?? '').match(SEAT_AT_END) ?? []
    if (seat && Object.hasOwn(SEATS, seat)) return { seat: seat as SeatName, node: node ?? null }
  }
  return null
}

const taskRecord = (row: Row): TaskRecord => ({
  id: row.id, title: row.task_title ?? '', name: row.display_name ?? '', seat: seatOf(row), status: row.status,
  dispatch: row.dispatch_id ?? null, createdAt: instant(row.created_at), completedAt: instant(row.completed_at),
})

/** Plugin and CLI name a worktree differently, so workspace IDs are the CLI's from the start (see service.ts). */
export function familyOf(rows: Row[], workspace: LocalWorkspace): Set<string> | null {
  const own = rows.filter((row) => row.worktreeId === workspace.id)
  if (own.length !== 1) return null
  const parent = (row: Row) => row.parentWorktreeId ?? row.workspaceLineage?.parentWorkspaceKey
  return new Set([workspace.id, ...rows.filter((row) => parent(row) === workspace.id).map((row) => row.worktreeId)])
}

/** At most a few CLI processes at once. */
function limited(cli: OrcaCli, slots: number): OrcaCli {
  const queue: (() => void)[] = []
  let busy = 0
  return async (args, options) => {
    if (busy >= slots) await new Promise<void>((resolve) => queue.push(resolve))
    else busy++
    try { return await cli(args, options) } finally {
      const next = queue.shift()
      if (next) next()
      else busy--
    }
  }
}

/**
 * Which of these Runs belong to this workspace. A tag can be copied, so a Run is the launch's own only if
 * the launched chat made its dispatches. When nobody can tell, all its workers must sit here. Without
 * workers nothing supports the tag, and the launch is shown from its own record alone.
 */
export function linksOf(runs: RunRow[], workers: WorkerRow[], family: Set<string>, launches: LaunchRecord[], workspace: string,
  creators: Map<string, string | null>) {
  const links = new Map<string, Link>()
  const near = (row: WorkerRow) => !!row.workspace && family.has(row.workspace)
  for (const run of runs) if (workers.some((row) => row.run === run.id && near(row))) links.set(run.id, { link: 'workers' })
  for (const launch of launchesHere(launches, workspace)) {
    const tagged = runs.filter((run) => tagOf(run) === launch.id).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    const own = tagged.find((run) => launch.sessionId && creators.get(run.id) === launch.sessionId)
    const possible = tagged.filter((run) => (!launch.sessionId || !creators.get(run.id))
      && links.has(run.id) && workers.every((row) => row.run !== run.id || near(row)))
    const run = own ?? (possible.length === 1 ? possible[0] : undefined)
    if (run) links.set(run.id, { link: 'launched', launch })
  }
  return links
}
export const tagOf = (run: RunRow) => run.objective.match(launchIdPattern)?.[1]
const launchesHere = (launches: LaunchRecord[], workspace: string) =>
  launches.filter((launch) => launch.workspaceId === workspace && launch.status !== 'failed')

const DETAILED_RUNS = 12
const PAGES = 10

export async function readOrca(source: OrcaCli, workspace: LocalWorkspace, launches: LaunchRecord[]): Promise<OrcaReading> {
  const cli = limited(source, 6)
  const failures: string[] = []
  let succeeded = 0
  let partial = false
  /** null on any failure. The caller decides what that leaves unknown. */
  async function read<T>(args: string[], pick: (reply: Row) => T): Promise<T | null> {
    try {
      const value = pick(await cli(args, { timeoutMs: 10_000 }) as Row)
      succeeded++
      return value
    } catch (error) {
      failures.push(error instanceof OrcaCliError ? error.code : 'unexpected_reply')
      return null
    }
  }
  async function pages<T>(args: string[], pick: (reply: Row) => { rows: T[]; next: string | null }) {
    const rows: T[] = []
    let cursor: string | null = null
    for (let page = 0; page < PAGES; page++) {
      const reply: { rows: T[]; next: string | null } | null = await read(cursor ? [...args, '--cursor', cursor] : args, pick)
      if (!reply) return null
      rows.push(...reply.rows)
      cursor = reply.next
      if (!cursor) return rows
    }
    partial = true
    return rows
  }

  const [runs, workers, family, agents] = await Promise.all([
    pages<RunRow>(['orchestration', 'run-list', '--full'], (reply) => ({
      rows: reply.runs.filter((row: Row) => /^run_[0-9a-f]{12}$/.test(row.id))   // not Orca's buckets for unbound mail
        .map((row: Row) => ({ id: row.id, objective: String(row.objective ?? ''), createdAt: instant(row.created_at) })),
      next: reply.nextCursor ?? null,
    })),
    pages<WorkerRow>(['orchestration', 'worker-list', '--full'], (reply) => {
      if (reply.scope?.source !== 'all') partial = true
      return { rows: reply.workers.map(workerRow), next: reply.page?.hasMore ? reply.page.nextCursor : null }
    }),
    read(['worktree', 'ps', '--limit', '500'], (reply) => {
      if (reply.truncated) partial = true
      return familyOf(reply.worktrees, workspace)
    }),
    read(['agent', 'list'], (reply) => {
      if (reply.truncated) partial = true
      return reply.agents.map((row: Row): AgentRow => ({
        session: row.orcaSessionId, agent: row.agent ?? null, state: row.state, workspace: row.worktreeId, title: String(row.title ?? ''), updatedAt: row.updatedAt,
      })) as AgentRow[]
    }),
  ])
  if (!family) partial = true

  const dispatches = new Map<string, Map<string, DispatchRecord | null>>()
  async function dispatchOf(run: string, task: string) {
    const known = dispatches.get(run) ?? new Map<string, DispatchRecord | null>()
    dispatches.set(run, known)
    if (!known.has(task)) {
      known.set(task, await read(['orchestration', 'dispatch-show', '--task', task, '--full'], ({ dispatch: row }): DispatchRecord => {
        if (row.task_id !== task || row.run_id !== run) throw new Error()
        return { id: row.id, task, status: row.status, creator: row.creator_orca_session_id?.replace('orca_session_id:', '') ?? null, at: instant(row.dispatched_at) }
      }))
    }
    return known.get(task)!
  }
  /** Workers can start helpers in the same Run, so a creator that is a worker itself does not count. */
  async function creatorOf(run: string) {
    const rows = (workers ?? []).filter((row) => row.run === run)
    const helpers = new Set(rows.map((row) => row.session))
    for (const task of [...new Set(rows.map((row) => row.task))].reverse().slice(0, 5)) {
      const creator = (await dispatchOf(run, task))?.creator
      if (creator && !helpers.has(creator)) return creator
    }
    return null
  }

  const details = new Map<string, RunDetail>()
  const near = family ?? new Set([workspace.id])
  const tags = new Set(launchesHere(launches, workspace.id).map((launch) => launch.id))
  const creators = new Map(await Promise.all((runs ?? []).filter((run) => tags.has(tagOf(run) ?? ''))
    .map(async (run) => [run.id, await creatorOf(run.id)] as const)))
  const links = linksOf(runs ?? [], workers ?? [], near, launches, workspace.id, creators)
  const live = (run: RunRow) => workers?.some((row) => row.run === run.id && !['reported', 'failed', 'lost'].includes(row.state))
  const linked = (runs ?? []).filter((run) => links.has(run.id))
    .sort((a, b) => Number(live(b)) - Number(live(a)) || (b.createdAt ?? 0) - (a.createdAt ?? 0))
  if (linked.slice(DETAILED_RUNS).some(live)) partial = true

  await Promise.all(linked.slice(0, DETAILED_RUNS).map(async (run) => {
    const [tasks, questions] = await Promise.all([
      read(['orchestration', 'task-list', '--run', run.id, '--full'], (reply) => {
        if (reply.runId !== run.id) throw new Error()
        return (reply.tasks as Row[]).map(taskRecord)
      }),
      read(['orchestration', 'inbox', '--run', run.id, '--pending-questions', '--full'], (reply) =>
        (reply.messages as Row[]).filter((row) => row.run_id === run.id && row.type === 'question').map(questionRow)),
    ])
    const whole = links.get(run.id)?.link === 'launched'
    const seen = (workers ?? []).filter((row) => row.run === run.id && (whole || near.has(row.workspace ?? '')))
    const named = new Map(tasks?.map((task) => [task.id, task.dispatch]))
    // The latest dispatch of a task decides. task-list names it only while the task runs.
    const ask = new Set([
      ...seen.filter((row) => !named.get(row.task) && seen.filter((other) => other.task === row.task).length > 1).map((row) => row.task),
      ...(questions ?? []).flatMap((question) => question.task && !named.get(question.task) ? [question.task] : []),
    ])
    const waits: RunDetail['waits'] = new Map()
    const creator = creators.get(run.id) ?? await creatorOf(run.id)
    await Promise.all([
      ...[...ask].map((task) => dispatchOf(run.id, task)),
      ...seen.filter((row) => row.state === 'working').map(async (row) => {
        const wait = await read(['orchestration', 'worker-show', '--dispatch', row.dispatch, '--full'], (reply) => ({
          // An absent field means Orca did not look. That is not a "no".
          waiting: reply.observation && 'agentWait' in reply.observation ? reply.observation.agentWait !== null : null,
          since: instant(reply.dispatch?.dispatchedAt),
        }))
        if (wait) waits.set(row.dispatch, wait)
      }),
    ])
    details.set(run.id, { creator, tasks, questions, dispatches: dispatches.get(run.id) ?? new Map(), waits })
  }))

  const problems: Problem[] = failures.includes('cli_missing') ? ['orca-cli-missing']
    : failures.length && !succeeded ? ['orca-unreachable']
    : failures.length || partial ? ['orca-partial'] : []
  return { runs, workers, family, agents, links, details, problems }
}
