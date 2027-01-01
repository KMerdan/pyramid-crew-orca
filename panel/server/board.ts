// Readings in, Board out. Nothing here reads, waits or guesses.
import { createHash } from 'node:crypto'
import { launchIdPattern, type LaunchRecord, type LocalWorkspace } from '../facts.ts'
import type { Board, Member, Problem, Project, Question, TeamRun } from '../protocol.ts'
import type { BoardFacts, BoardReading } from './core.ts'
import { nextStep } from './next.ts'
import { linkOf, type AgentRow, type OrcaReading, type RunDetail, type RunRow, type WorkerRow } from './readings.ts'

/** A Run with what the next step needs. Only the TeamRun part reaches the panel. */
export interface Team extends TeamRun {
  questionsRead: boolean
  /** Members at a prompt that only a person can answer. */
  prompts: string[]
  /** Failed, lost and reported members whose result nobody has dealt with yet. */
  broken: string[]
  reported: string[]
  /** How to show a member. Worker side only. */
  places: Map<string, Place>
}
export interface Place { workspace: string; terminal: string | null }

const TASKS = 200
/** Orca lists a new chat shortly after it accepted the launch. */
const SETTLING_MS = 60_000

/** Agents write these texts, so paths and Core's tokens can be in them. */
export function clean(text: string, max = 400) {
  const shown = text
    .replace(/(?:file:\/\/)?(?:~|\/(?:Users|home|root|private|tmp|var|opt|etc|Volumes|Applications|Library|workspace|mnt))(?:\/[^\s/'"`<>()[\]{},;]+)+\/?/g,
      (path) => {
        const parts = path.replace(/^file:\/\//, '').split('/').filter(Boolean)
        return parts.length > 2 ? '…/' + parts.pop() : '…'   // two parts can be somebody's home folder
      })
    .replace(/\b[A-Za-z]:\\[^\s'"`<>]+/g, (path) => '…\\' + path.split('\\').pop())
    .replace(/\b(?:GUARD|CTX)-[A-Z0-9-]{8,}/g, '…')
    .trim()
  return shown.length > max ? shown.slice(0, max - 1) + '…' : shown
}

/** The CLI's workspace ID contains the folder. The panel only needs to tell two apart. */
export const publicId = (workspace: string) => createHash('sha256').update(workspace).digest('hex').slice(0, 16)

function nodeIn(text: string, facts: BoardFacts | null) {
  const found = facts?.tasks.filter((task) => new RegExp(`(?<![\\w-])${task.id}(?![\\w-])`).test(text)) ?? []
  return found.length === 1 ? found[0].id : null
}

const ended = (member: Member) => ['reported', 'failed', 'lost'].includes(member.state)

function coordinatorOf(key: string, session: string | null, launch: LaunchRecord | undefined, agents: AgentRow[] | null, now: number) {
  const row = agents?.find((agent) => agent.session === session)
  const fresh = launch && now - launch.at < SETTLING_MS
  const state: Member['state'] = !agents || !session ? 'unknown'
    : !row ? (fresh ? 'starting' : 'lost')
    : row.state === 'working' ? 'working' : 'waiting'
  const member: Member = {
    key, name: 'Coordinator', seat: 'coordinator', task: null, nodeId: null, state,
    agent: row?.agent ?? launch?.agent ?? null, model: launch?.model ?? null, since: null, openable: !!row || !!launch,
  }
  // Without its chat, the workspace is where the owner can look for a lost team.
  const workspace = row?.workspace ?? launch?.workspaceId
  return { member, row, place: workspace ? { workspace, terminal: null } : null }
}

function teamOf(run: RunRow, link: 'launched' | 'workers', launch: LaunchRecord | undefined, orca: OrcaReading, detail: RunDetail,
  family: Set<string>, facts: BoardFacts | null, now: number): Team {
  const { tasks, questions, dispatches, waits } = detail
  const places = new Map<string, Place>()
  const prompts: string[] = []
  const rows = new Map<string, WorkerRow[]>()
  for (const row of orca.workers ?? []) {
    // A Run that was not started here can also work elsewhere. Those members stay out.
    if (row.run !== run.id || (link === 'workers' && !(row.workspace && family.has(row.workspace)))) continue
    rows.set(row.task, [...rows.get(row.task) ?? [], row])
  }
  const members: Member[] = []
  const latest = new Map<string, string>()
  for (const [id, all] of rows) {
    const task = tasks?.find((one) => one.id === id)
    const current = task?.dispatch ?? dispatches.get(id)?.id ?? (new Set(all.map((row) => row.dispatch)).size === 1 ? all[0].dispatch : null)
    if (current) latest.set(id, current)
    // Without a known latest dispatch every candidate stays visible, as unknown.
    const shown = new Map(all.filter((row) => !current || row.dispatch === current).map((row) => [row.dispatch, row]))
    for (const row of shown.values()) {
      const same = all.filter((other) => other.dispatch === row.dispatch)
      const agreed = !!current && same.every((other) => JSON.stringify(other) === JSON.stringify(row))
      const agent = orca.agents?.find((one) => one.session === row.session)
      let state = agreed ? row.state : 'unknown'
      if (state === 'working' && (waits.get(row.dispatch)?.waiting || agent?.state === 'waiting' || agent?.state === 'blocked')) {
        state = 'waiting'
        prompts.push(row.dispatch)
      } else if (state === 'working' && agent?.state === 'done') state = 'waiting'   // its turn ended without a report
      if (row.workspace) places.set(row.dispatch, { workspace: row.workspace, terminal: row.terminal })
      const title = task ? task.title || task.name : ''
      members.push({
        key: row.dispatch, name: clean(task?.name || title || id, 120), seat: null, task: title ? clean(title, 200) : null,
        nodeId: nodeIn(`${task?.name ?? ''} ${title}`, facts), state, agent: row.agent, model: row.model,
        since: ['reported', 'failed', 'lost'].includes(state) ? task?.completedAt ?? null
          : waits.get(row.dispatch)?.since ?? dispatches.get(id)?.at ?? null,
        openable: !!row.workspace,
      })
    }
  }

  const asked: Question[] = (questions ?? []).flatMap((question) => {
    const asker = members.find((one) => one.key === question.dispatch)
    const task = question.task
    const known = !!task && (latest.has(task) || !!tasks?.some((one) => one.id === task && one.dispatch) || !!dispatches.get(task))
    const current = task ? latest.get(task) ?? tasks?.find((one) => one.id === task)?.dispatch ?? dispatches.get(task)?.id : undefined
    if (known && current !== question.dispatch) return []   // from a superseded dispatch
    if (asker && ended(asker)) return []
    // In a Run that also works elsewhere, a question without a visible asker may be someone else's.
    if (!asker && link === 'workers') return []
    return [{ id: question.id, from: asker?.key ?? null, text: clean(question.text, 2000), askedAt: question.askedAt }]
  })
  for (const member of members) if (member.state === 'working' && asked.some((question) => question.from === member.key)) member.state = 'waiting'

  const creator = [...dispatches.values()].find((one) => one?.creator)?.creator ?? null
  const { member: coordinator, row: chat, place } = coordinatorOf(launch?.id ?? run.id, creator ?? launch?.sessionId ?? null, launch, orca.agents, now)
  if (place) places.set(coordinator.key, place)
  if (link === 'launched' && (chat?.state === 'waiting' || chat?.state === 'blocked')) prompts.push(coordinator.key)

  // A result is open while Core still holds its claim, or while an idle coordinator has not had a turn since.
  const claimed = new Set(facts?.tasks.filter((task) => task.claimed).map((task) => task.id))
  const open = (member: Member) => (!!member.nodeId && claimed.has(member.nodeId))
    || (!!chat && chat.state !== 'working' && member.since !== null && chat.updatedAt < member.since)
    // Orca still counts a lost worker's dispatch as running, so somebody has to settle it.
    || (member.state === 'lost' && member.since === null)
  const unfinished = link === 'launched' && (!tasks?.length || tasks.some((task) => !['completed', 'failed'].includes(task.status)))
  const is = (...states: Member['state'][]) => members.some((member) => states.includes(member.state))
  const lead = link === 'launched' ? coordinator.state : null
  const state: TeamRun['state'] = !tasks || !questions || !orca.workers ? 'unknown'
    : asked.length || prompts.length ? 'waiting'
    : is('working') || lead === 'working' ? 'active'
    : is('starting') || lead === 'starting' ? 'starting'
    : is('unknown') || lead === 'unknown' ? 'unknown'
    : is('waiting') || (unfinished && lead !== 'lost') ? 'waiting' : 'settled'
  if (coordinator.state === 'waiting' && state === 'settled') coordinator.state = 'reported'
  return {
    id: run.id, objective: clean(run.objective.replace(launchIdPattern, '').replace(/ {2,}/g, ' ')), link, state, coordinator, members,
    questions: asked, createdAt: run.createdAt, dismissable: false,
    questionsRead: !!questions, prompts, places,
    broken: members.filter((member) => (member.state === 'failed' || member.state === 'lost') && open(member)).map((member) => member.key),
    reported: members.filter((member) => member.state === 'reported' && open(member)).map((member) => member.key),
  }
}

/** A launch whose Run has not appeared. Until the owner or a Run settles it, it may be a running team. */
function launchOnly(launch: LaunchRecord, orca: OrcaReading, started: ReadonlySet<string>, now: number): Team {
  const { member: coordinator, row, place } = coordinatorOf(launch.id, launch.sessionId, launch, orca.agents, now)
  const pending = launch.status === 'starting' && started.has(launch.id)
  const places = new Map<string, Place>(place ? [[launch.id, place]] : [])
  if (pending) coordinator.state = 'starting'
  const uncertain = !pending && launch.status !== 'launched'
  const gone = coordinator.state === 'lost' || !launch.sessionId   // without a session nobody but the owner can look
  const asks = row?.state === 'waiting' || row?.state === 'blocked'
  const state = pending ? 'starting' : uncertain || coordinator.state === 'lost' || coordinator.state === 'unknown' ? 'unknown'
    : coordinator.state === 'waiting' ? 'waiting' : 'starting'
  return {
    id: launch.id, objective: '', link: 'launched', state, coordinator, members: [], questions: [], createdAt: launch.at,
    // If Orca's Runs or agents are unreadable, the team may well be there.
    dismissable: !!orca.runs && !pending && (uncertain || (!!orca.agents && gone)),
    questionsRead: true, prompts: asks ? [launch.id] : [], broken: [], reported: [], places,
  }
}

/** started: launches this worker process began. A "starting" record from an earlier process is uncertain. */
export function teamsOf(workspace: LocalWorkspace, orca: OrcaReading, launches: LaunchRecord[], started: ReadonlySet<string>,
  facts: BoardFacts | null, now: number): Team[] {
  const family = orca.family ?? new Set([workspace.id])
  const appeared = new Set<string>()
  const teams = (orca.runs ?? []).flatMap((run) => {
    const tie = linkOf(run, orca.workers ?? [], family, launches, workspace.id)
    if (tie?.launch) appeared.add(tie.launch.id)
    const detail = orca.details.get(run.id)
    return tie && detail ? [teamOf(run, tie.link, tie.launch, orca, detail, family, facts, now)] : []
  })
  const waiting = launches.filter((launch) => launch.workspaceId === workspace.id && !appeared.has(launch.id)
    && launch.status !== 'failed' && launch.status !== 'dismissed')
  return [...teams, ...waiting.map((launch) => launchOnly(launch, orca, started, now))]
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

/** Runs that no worker and no known launch ties to any workspace. Runs of other workspaces are not counted. */
function unlinked(orca: OrcaReading, launches: LaunchRecord[]) {
  if (!orca.runs || !orca.workers) return 0   // problems already says that Orca was not read
  const worked = new Set(orca.workers.map((row) => row.run))
  return orca.runs.filter((run) => !worked.has(run.id)
    && !launches.some((launch) => launch.id === run.objective.match(launchIdPattern)?.[1])).length
}

const NO_PROJECT: Project = {
  state: 'none', title: null, goal: null, lifecycle: null, progress: null, tasks: [], tasksOmitted: 0, models: null,
}

function projectOf(core: BoardReading): Project {
  if (core.state !== 'ready') return { ...NO_PROJECT, state: core.state }
  const { title, goal, lifecycle, progress, tasks, models } = core.facts
  // Keep Core's order. Only in a very long plan do finished tasks give way.
  const room = TASKS - tasks.filter((task) => task.state !== 'verified').length
  let finished = 0
  const shown = tasks.length <= TASKS ? tasks : tasks.filter((task) => task.state !== 'verified' || ++finished <= room).slice(0, TASKS)
  return {
    state: 'ready', title: clean(title), goal: goal ? clean(goal, 1000) : null, lifecycle, progress,
    tasks: shown.map((task) => ({ ...task, title: clean(task.title, 200) })), tasksOmitted: tasks.length - shown.length, models,
  }
}

export interface Readings {
  workspace: LocalWorkspace | null
  core: BoardReading
  orca: OrcaReading | null
  launches: LaunchRecord[]
  started: ReadonlySet<string>
  now: number
}

export function reduceBoard({ workspace, core, orca, launches, started, now }: Readings): { board: Board; places: Map<string, Place> } {
  const places = new Map<string, Place>()
  const board: Board = {
    schema: 'crew-board-v1', workspace: null, project: NO_PROJECT, runs: [], unlinkedRuns: 0,
    next: { code: 'unknown', owner: 'none', member: null, nodes: [] }, problems: [], observedAt: now,
  }
  if (!workspace) return { board, places }
  board.workspace = { id: publicId(workspace.id), name: clean(workspace.name, 120), branch: workspace.branch }
  if (!workspace.isLocal || !orca) {
    board.project = { ...NO_PROJECT, state: 'unreadable' }
    board.problems = ['remote-workspace']
    return { board, places }
  }
  const teams = teamsOf(workspace, orca, launches, started, core.state === 'ready' ? core.facts : null, now)
  for (const team of teams) for (const [key, place] of team.places) places.set(key, place)
  const problems: Problem[] = [...orca.problems]
  if (core.state === 'unreadable') problems.push(core.problem)
  if (core.state === 'ready' && !core.facts.models) problems.push('models-unknown')
  board.project = projectOf(core)
  board.runs = teams.map(({ id, objective, link, state, coordinator, members, questions, createdAt, dismissable }) =>
    ({ id, objective, link, state, coordinator, members, questions, createdAt, dismissable }))
  board.unlinkedRuns = unlinked(orca, launches)
  board.next = nextStep({ core, teams, orcaRead: !!orca.runs && !!orca.workers && !!orca.family })
  board.problems = problems
  return { board, places }
}
