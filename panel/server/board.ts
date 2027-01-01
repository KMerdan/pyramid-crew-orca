// Readings in, Board out. Nothing here reads, waits or guesses.
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import type { LaunchRecord, LocalWorkspace } from '../facts.ts'
import type { Board, Member, Problem, Project, Question, TeamRun } from '../protocol.ts'
import type { BoardFacts, BoardReading } from './core.ts'
import { nextStep } from './next.ts'
import { tagOf, type AgentRow, type Link, type OrcaReading, type RunDetail, type RunRow, type WorkerRow } from './readings.ts'

/** A Run with what the next step needs. Only the TeamRun part reaches the panel. */
export interface Team extends TeamRun {
  questionsRead: boolean
  /** Members at a prompt that only a person can answer. */
  prompts: string[]
  /** What waits for somebody, and whose turn it is. */
  asked: Open[]
  broken: Open[]
  reported: Open[]
  /** How to show a member. Worker side only. */
  places: Map<string, Place>
}
export interface Open { key: string | null; owner: 'coordinator' | 'you' }
export interface Place { workspace: string; terminal: string | null }

const TASKS = 200
/** Orca lists a new chat shortly after it accepted the launch. */
const SETTLING_MS = 60_000
/** Orca wakes an idle coordinator for a report or a question within this time. After it, nobody is coming. */
const WAKING_MS = 120_000

/** The launch and seat tags, also where a title was cut short inside one. */
const TAGS = /\s*\[(?:crew:[0-9a-f]*|seat:[a-z-]*(?: [a-z0-9-]*)?)(?:\]|(?:…|\.{3})?$)/gi

const ROOTS = 'Users|home|root|private|tmp|var|opt|etc|Volumes|Applications|Library|System|workspace|mnt|media|srv|data|usr|nix|run'
const PATHS = new RegExp(`(?:file://)?(?:~\\w*|(?<!…)/(?:${ROOTS}))(?:/[^\\s/'"\`<>()[\\]{},;]+)+/?`, 'g')

/** A folder we know is found as a whole, also with spaces in it, escaped or not. */
const exactly = (folder: string) => new RegExp('(?:file://)?(?:/private)?'
  + folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '(?: |\\\\ |%20)') + '(?![\\w-])', 'g')

/** Agents and plans write these texts, so paths and Core's tokens can be in them. */
export const clean = (text: string, max: number, folders: { workspace: string; home: string }) =>
  scrub(text, max, [folders.workspace], folders.home)

function scrub(text: string, max: number, folders: string[], home: string) {
  let known = text.replace(TAGS, '')
  for (const folder of [...folders].sort((a, b) => b.length - a.length)) if (folder.length > 1) known = known.replace(exactly(folder), '…')
  const shown = known
    .replace(exactly(home), '~')
    .replace(PATHS,
      (path) => {
        const parts = path.replace(/^file:\/\//, '').split('/').filter(Boolean)
        return parts.length > 2 ? '…/' + parts.pop() : '…'   // two parts can be somebody's home folder
      })
    .replace(/\b[A-Za-z]:\\[^\s'"`<>]+/g, (path) => '…\\' + path.split('\\').pop())
    .replace(/\b(?:GUARD|CTX)-[A-Z0-9-]{8,}/gi, '…')
    .trim()
  return shown.length > max ? shown.slice(0, max - 1) + '…' : shown
}

/** The CLI's workspace ID contains the folder. The panel only needs to tell two apart. */
export const publicId = (workspace: string) => createHash('sha256').update(workspace).digest('hex').slice(0, 16)

function nodeIn(text: string, facts: BoardFacts | null) {
  const found = facts?.tasks.filter((task) => new RegExp(`(?<![\\w-])${task.id}(?![\\w-])`).test(text)) ?? []
  return found.length === 1 ? found[0].id : null
}

type Text = (text: string, max?: number) => string
const chatOf = (row: AgentRow | undefined, text: Text) => row && text(row.title, 120) || null

const ended = (member: Member) => ['reported', 'failed', 'lost'].includes(member.state)

function coordinatorOf(key: string, session: string | null, launch: LaunchRecord | undefined, agents: AgentRow[] | null, now: number, text: Text) {
  const row = agents?.find((agent) => agent.session === session)
  const fresh = launch && now - launch.at < SETTLING_MS
  const state: Member['state'] = !agents || !session ? 'unknown'
    : !row ? (fresh ? 'starting' : 'lost')
    : row.state === 'working' ? 'working' : row.state === 'done' ? 'idle' : 'waiting'
  // Without its chat, the workspace is where the owner can look for a lost team.
  const workspace = row?.workspace ?? launch?.workspaceId
  const member: Member = {
    key, name: 'Coordinator', seat: 'coordinator', task: null, nodeId: null, state,
    agent: row?.agent ?? launch?.agent ?? null, model: launch?.model ?? null, since: null,
    opens: workspace ? 'workspace' : null, chat: chatOf(row, text),
  }
  return { member, row, place: workspace ? { workspace, terminal: null } : null }
}

/** Core names a joint gate only for a group. */
function planDone({ nodes, planId }: LaunchRecord, facts: BoardFacts | null) {
  if (!facts) return false
  if (facts.context.planId !== planId) return true
  const gate = nodes.length > 1 && facts.gates.find((one) => !nodes.includes(one.id) && nodes.every((id) => one.covers.includes(id)))
  return nodes.length > 0 && [...nodes, ...gate ? [gate.id] : []].every((id) => facts.verified.includes(id))
}

function teamOf(run: RunRow, { link, launch }: Link, orca: OrcaReading, detail: RunDetail,
  family: Set<string>, facts: BoardFacts | null, now: number, text: Text): Team {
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
      const agent = orca.agents?.find((one) => !!row.session && one.session === row.session)
      let state = agreed ? row.state : 'unknown'
      if (state === 'working' && (waits.get(row.dispatch)?.waiting || agent?.state === 'waiting' || agent?.state === 'blocked')) {
        state = 'waiting'
        prompts.push(row.dispatch)
      } else if (state === 'working' && agent?.state === 'done') state = 'idle'
      if (row.workspace) places.set(row.dispatch, { workspace: row.workspace, terminal: row.terminal })
      const title = text(task?.title || task?.name || '', 200)
      const name = text(task?.name ?? '', 120)
      const tag = task?.seat
      members.push({
        key: row.dispatch, name: name || text(title, 120) || id, seat: tag?.seat ?? null, task: title || null,
        nodeId: tag ? facts?.tasks.find((one) => one.id === tag.node)?.id ?? null : nodeIn(`${name} ${title}`, facts), state, agent: row.agent, model: row.model,
        since: ['reported', 'failed', 'lost'].includes(state) ? task?.completedAt ?? null
          : waits.get(row.dispatch)?.since ?? dispatches.get(id)?.at ?? null,
        opens: !row.workspace ? null : row.terminal ? 'terminal' : 'workspace', chat: chatOf(agent, text),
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
    return [{ id: question.id, from: asker?.key ?? null, text: text(question.text, 2000), askedAt: question.askedAt }]
  })
  for (const member of members) if (['working', 'idle'].includes(member.state) && asked.some((question) => question.from === member.key)) member.state = 'waiting'

  const { member: coordinator, row: chat, place } =
    coordinatorOf(launch?.id ?? run.id, launch?.sessionId ?? detail.creator, launch, orca.agents, now, text)
  if (place) places.set(coordinator.key, place)

  const is = (...states: Member['state'][]) => members.some((member) => states.includes(member.state))
  // Elsewhere a coordinator may be busy with other work, so there it counts only for a worker that waits for it.
  const lead = launch || is('idle') || asked.length ? coordinator.state : null
  if (lead === 'waiting') prompts.unshift(coordinator.key)

  const waking = (at: number | null) => chat?.state === 'done' && at !== null && chat.updatedAt < at && now - at < WAKING_MS
  const turn = (key: string | null, at: number | null): Open =>
    ({ key, owner: chat?.state === 'working' || waking(at) ? 'coordinator' : 'you' })
  const claimed = new Set(facts?.tasks.filter((task) => task.claimed).map((task) => task.id))
  /** A result stays open until its coordinator had a turn after it. */
  const open = (member: Member) => {
    const { since, state, nodeId } = member
    const held = !!nodeId && claimed.has(nodeId)
    // Orca still counts a lost worker's dispatch as running, so somebody has to settle it.
    if (since === null && state === 'lost') return true
    if (!chat) return held
    if (since !== null && chat.updatedAt < since) return true
    if (chat.state === 'working') return held || (since !== null && now - since < WAKING_MS)
    // Its coordinator stopped with this failure unsolved.
    return !!launch && state !== 'reported' && !members.some((other) => other !== member && !!nodeId && other.nodeId === nodeId)
  }

  const state: TeamRun['state'] = !tasks || !questions || !orca.workers ? 'unknown'
    : asked.length || prompts.length ? 'waiting'
    : is('working') || lead === 'working' ? 'active'
    : is('starting') || lead === 'starting' ? 'starting'
    : members.some((member) => ended(member) && waking(member.since)) ? 'active'
    : launch?.status === 'dismissed' && orca.agents ? 'settled'
    : is('unknown') || lead === 'unknown' ? 'unknown'
    : launch ? (coordinator.state === 'lost' || planDone(launch, facts) ? 'settled' : 'stalled')
    : is('idle') && coordinator.state !== 'lost' ? 'stalled' : 'settled'
  // An earlier team asks for nothing. What it left behind shows in Core.
  const opened = (...states: Member['state'][]) => state === 'settled' && (launch || coordinator.state === 'lost') ? []
    : members.filter((member) => states.includes(member.state) && open(member)).map((member) => turn(member.key, member.since))
  return {
    id: run.id, objective: text(run.objective), link, state, coordinator, members,
    questions: asked, createdAt: run.createdAt, launchId: launch?.id ?? null,
    dismissable: !!launch && !!orca.agents && !!tasks && !!questions && !!orca.workers && (state === 'stalled' || state === 'unknown'),
    questionsRead: !!questions, prompts, places,
    asked: asked.map((question) => turn(question.from, question.askedAt)), broken: opened('failed', 'lost'), reported: opened('reported'),
  }
}

/** A launch without a worker that proves its Run. Its coordinator may still be starting, or do the work alone. */
function launchOnly(launch: LaunchRecord, orca: OrcaReading, started: ReadonlySet<string>, facts: BoardFacts | null, now: number, text: Text): Team {
  const { member: coordinator, row, place } = coordinatorOf(launch.id, launch.sessionId, launch, orca.agents, now, text)
  const pending = launch.status === 'starting' && started.has(launch.id)
  if (pending) coordinator.state = 'starting'
  const lead = coordinator.state
  const uncertain = !pending && launch.status !== 'launched'
  const state = lead === 'waiting' ? 'waiting'
    : pending || lead === 'working' ? 'starting'
    : !orca.runs || !orca.workers ? 'unknown'   // its team may be there, unread
    : lead === 'lost' && orca.runs.some((run) => tagOf(run) === launch.id) ? 'settled'
    : uncertain || lead === 'lost' || lead === 'unknown' ? 'unknown'
    : lead !== 'idle' ? 'starting' : planDone(launch, facts) ? 'settled' : 'stalled'
  return {
    id: launch.id, objective: '', link: 'launched', state, coordinator, members: [], questions: [], createdAt: launch.at, launchId: launch.id,
    // If Orca could not be read, the team may well be there. Without a session nobody but the owner can look.
    dismissable: !!orca.runs && !!orca.workers && !pending && launch.status !== 'dismissed' && lead !== 'working' && state !== 'settled'
      && (uncertain || state === 'stalled' || (!!orca.agents && (lead === 'lost' || !launch.sessionId))),
    questionsRead: true, prompts: lead === 'waiting' ? [launch.id] : [], asked: [], broken: [], reported: [],
    places: new Map(place ? [[launch.id, place]] : []),
  }
}

/** started: launches this worker process began. A "starting" record from an earlier process is uncertain. */
export function teamsOf(workspace: LocalWorkspace, orca: OrcaReading, launches: LaunchRecord[], started: ReadonlySet<string>,
  facts: BoardFacts | null, now: number): Team[] {
  const family = orca.family ?? new Set([workspace.id])
  const text = textFor(workspace, family)
  const teams = (orca.runs ?? []).flatMap((run) => {
    const link = orca.links.get(run.id)
    const detail = orca.details.get(run.id)
    return link && detail ? [teamOf(run, link, orca, detail, family, facts, now, text)] : []
  })
  const appeared = new Set([...orca.links.values()].map((link) => link.launch?.id))
  const waiting = launches.filter((launch) => launch.workspaceId === workspace.id && !appeared.has(launch.id)
    && launch.status !== 'failed')
  return [...teams, ...waiting.map((launch) => launchOnly(launch, orca, started, facts, now, text))
    // The owner cleared it, yet its chat goes on.
    .filter((team) => launches.find((one) => one.id === team.id)?.status !== 'dismissed' || ['working', 'waiting'].includes(team.coordinator!.state))]
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
}

/** Cleans with every folder this board can speak about. A worktree's ID ends with its folder. */
function textFor(workspace: LocalWorkspace, family: Iterable<string>): Text {
  const folders = [workspace.path, ...[...family].flatMap((id) => id.split('::')[1] ?? [])]
  return (text, max = 400) => scrub(text, max, folders, homedir())
}

/** Runs that no worker and no known launch ties to any workspace. Runs of other workspaces are not counted. */
function unlinked(orca: OrcaReading, launches: LaunchRecord[]) {
  if (!orca.runs || !orca.workers) return null
  const worked = new Set(orca.workers.map((row) => row.run))
  return orca.runs.filter((run) => !worked.has(run.id)
    && !launches.some((launch) => launch.id === tagOf(run))).length
}

const NO_PROJECT: Project = {
  state: 'none', title: null, goal: null, lifecycle: null, progress: null, tasks: [], tasksOmitted: 0, models: null,
}

function projectOf(core: BoardReading, text: Text): Project {
  if (core.state !== 'ready') return { ...NO_PROJECT, state: core.state }
  const { title, goal, lifecycle, progress, tasks, models } = core.facts
  // Keep Core's order. Only in a very long plan do finished tasks give way.
  const room = TASKS - tasks.filter((task) => task.state !== 'verified').length
  let finished = 0
  const shown = tasks.length <= TASKS ? tasks : tasks.filter((task) => task.state !== 'verified' || ++finished <= room).slice(0, TASKS)
  return {
    state: 'ready', title: text(title), goal: goal ? text(goal, 1000) : null, lifecycle, progress,
    tasks: shown.map((task) => ({ ...task, title: text(task.title, 200) })), tasksOmitted: tasks.length - shown.length, models,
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
    schema: 'crew-board-v1', workspace: null, project: NO_PROJECT, runs: [], unlinkedRuns: null,
    next: { code: 'unknown', owner: 'none', member: null, nodes: [] }, problems: [], observedAt: now,
  }
  if (!workspace) return { board, places }
  const text = textFor(workspace, orca?.family ?? [])
  board.workspace = { id: publicId(workspace.id), name: text(workspace.name, 120), branch: workspace.branch }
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
  board.project = projectOf(core, text)
  board.runs = teams.map(({ id, objective, link, state, coordinator, members, questions, createdAt, launchId, dismissable }) =>
    ({ id, objective, link, state, coordinator, members, questions, createdAt, launchId, dismissable }))
  board.unlinkedRuns = unlinked(orca, launches)
  board.next = nextStep({ core, teams, orcaRead: !!orca.runs && !!orca.workers && !!orca.family })
  board.problems = problems
  return { board, places }
}
