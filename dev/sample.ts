// Invented boards for the simulated bridge. No real project data.
import type { AgentChoice, Board, LaunchReply, Member, Proposal, Refusal, TaskRow, TaskState, TeamRun } from '../panel/protocol.ts'

const MIN = 60_000
const ago = (minutes: number) => Date.now() - minutes * MIN

const task = (id: string, title: string, state: TaskState, more: Partial<TaskRow> = {}): TaskRow =>
  ({ id, title, kind: 'implementation', stage: 'execute', state, gate: false, claimed: false, ...more })

const tasks: TaskRow[] = [
  task('T-01', 'CSV の列名を読み取る', 'verified'),
  task('T-02', '取り込み画面の下書きを作る', 'verified', { stage: 'plan' }),
  task('T-03', '重複した行を見つける', 'awaiting-check'),
  task('T-04', '中断したところから再開する', 'working', { claimed: true }),
  task('T-05', 'エラーの行を一覧で見せる', 'working', { claimed: true }),
  task('T-06', '100件の取り込みを通しで確かめる', 'locked', { stage: 'check', gate: true, kind: 'audit' }),
  task('T-07', '取り込み履歴を保存する', 'blocked'),
  task('T-08', '履歴から取り込みを取り消す', 'locked'),
]

const member = (key: string, name: string, more: Partial<Member>): Member =>
  ({ key, name, seat: 'builder', task: null, nodeId: null, state: 'working', agent: 'claude', model: 'claude-sonnet-5-6', since: ago(12), opens: 'terminal', chat: null, ...more })

const coordinator = member('launch-1', '', { seat: 'coordinator', agent: 'codex', model: 'gpt-5.5', since: ago(47), opens: 'workspace', chat: 'CSV 取り込みの進行' })

export const run = (more: Partial<TeamRun> = {}): TeamRun => ({
  id: 'run-1',
  objective: 'CSV の取り込みを、途中で止まっても重複なく再開できるようにする',
  link: 'launched',
  state: 'active',
  coordinator,
  members: [
    member('d-1', 'ミナト', { task: '中断したところから再開する', nodeId: 'T-04' }),
    member('d-2', 'ソラ', { nodeId: 'T-05', since: ago(6), agent: 'codex', model: null }),
    member('d-3', 'ハル', { seat: 'behavior', task: '重複した行を見つける', nodeId: 'T-03', state: 'reported', since: ago(3) }),
  ],
  questions: [],
  createdAt: ago(47),
  launchId: 'launch-1',
  dismissable: false,
  ...more,
})

const board = (more: Partial<Board> = {}): Board => ({
  schema: 'crew-board-v1',
  workspace: { id: 'ws-a', name: 'CSV取り込み', branch: 'feature/csv-import' },
  project: {
    state: 'ready', title: 'CSV 取り込みの再開', goal: '途中で止まっても、同じ行が二重に登録されない取り込みにする。', lifecycle: 'active',
    progress: { implemented: 3, executable: 7, verified: 2, primary: 9 }, tasks, tasksOmitted: 0,
    models: { host: 'claude', roles: { plan: 'opus', execute: 'sonnet', check: 'opus', advise: 'fable' } },
  },
  runs: [run()],
  unlinkedRuns: 0,
  next: { code: 'wait-for-team', owner: 'member', member: 'd-1', nodes: ['T-04'] },
  problems: [],
  observedAt: Date.now(),
  ...more,
})

const emptyProject: Board['project'] = { state: 'none', title: null, goal: null, lifecycle: null, progress: null, tasks: [], tasksOmitted: 0, models: null }
const settledRun = run({
  id: 'run-0', state: 'settled', objective: '取り込み画面の下書きを作り、列名の読み取りを確かめる', createdAt: ago(3 * 1440),
  members: [member('d-0', 'リク', { state: 'reported', opens: null })],
  coordinator: { ...coordinator, key: 'launch-0', opens: null, state: 'reported' }, launchId: 'launch-0',
})
const idled = member('d-2', 'ソラ', { nodeId: 'T-05', state: 'idle', since: ago(9), opens: 'workspace', chat: 'エラー一覧の実装' })
const stalled = (more: Partial<TeamRun>) => board({
  runs: [run({ state: 'stalled', coordinator: { ...coordinator, state: 'idle', since: null }, members: [idled], ...more })],
  next: { code: 'reconcile', owner: 'you', member: 'd-2', nodes: ['T-05'] },
})
const idle = tasks.map((t): TaskRow => (t.state === 'working' ? { ...t, state: 'ready', claimed: false } : t))

export const hostile = '<img src=x onerror="window.hacked=1"><script>window.hacked=1</script>"\'&'
const evil = `${hostile}${'長い文字列'.repeat(8)}${'x'.repeat(90)}`

/** What the worker says when nobody can tell. */
const unclear: Board['next'] = { code: 'unknown', owner: 'none', member: null, nodes: [] }

export const scenes: Record<string, () => Board> = {
  working: () => board(),
  question: () => board({
    runs: [run({
      state: 'waiting',
      members: [
        member('d-1', 'ミナト', { task: '中断したところから再開する', nodeId: 'T-04', state: 'waiting', since: ago(18) }),
        member('d-2', 'ソラ', { nodeId: 'T-05', since: ago(6) }),
      ],
      questions: [{ id: 'q-1', from: 'd-1', text: '50行目で止まった場合、49行目までを残して再開しますか。それとも最初からやり直しますか。', askedAt: ago(18) }],
    }), settledRun],
    next: { code: 'answer-question', owner: 'you', member: 'd-1', nodes: ['T-04'] },
  }),
  idle: () => board({
    runs: [run({
      coordinator: { ...coordinator, state: 'idle', since: null },
      members: [
        member('d-1', 'ミナト', { task: '中断したところから再開する', nodeId: 'T-04' }),
        member('d-2', 'ソラ', { nodeId: 'T-05', state: 'idle', since: ago(9), opens: 'workspace', chat: 'エラー一覧の実装' }),
      ],
    })],
    next: { code: 'wait-for-team', owner: 'member', member: 'd-1', nodes: ['T-04'] },
  }),
  stalled: () => stalled({ dismissable: true }),
  'stalled-elsewhere': () => stalled({ link: 'workers', launchId: null }),
  'never-started': () => board({
    runs: [run({
      id: 'abcdefabcdef', launchId: 'abcdefabcdef', state: 'stalled', objective: '', members: [], dismissable: true,
      coordinator: { ...coordinator, key: 'abcdefabcdef', state: 'idle', since: null },
    })],
    project: { ...board().project, tasks: idle },
    next: { code: 'reconcile', owner: 'you', member: 'abcdefabcdef', nodes: [] },
  }),
  stuck: () => board({
    runs: [run({ members: [
      member('d-1', 'ミナト', { nodeId: 'T-04', state: 'failed', since: ago(25) }),
      member('d-2', 'ソラ', { nodeId: 'T-05', state: 'lost', since: null, agent: null, model: null }),
    ] })],
    next: { code: 'resolve-blocker', owner: 'you', member: 'd-1', nodes: ['T-04'] },
  }),
  reported: () => board({
    runs: [run({ members: [member('d-3', 'ハル', { nodeId: 'T-03', state: 'reported', since: ago(3) })] })],
    next: { code: 'review-report', owner: 'coordinator', member: 'd-3', nodes: ['T-03'] },
  }),
  ready: () => board({
    runs: [settledRun], project: { ...board().project, tasks: idle },
    next: { code: 'start-team', owner: 'you', member: null, nodes: ['T-04', 'T-05'] },
  }),
  uncertain: () => board({
    runs: [run({ id: 'abcdefabcdef', launchId: 'abcdefabcdef', state: 'unknown', objective: '', members: [], dismissable: true, coordinator: { ...coordinator, state: 'unknown', key: 'abcdefabcdef' } })],
    project: { ...board().project, tasks: idle },
    next: unclear,
  }),
  // The gate is no finished build, and the outcome after it is not among the tasks at all.
  check: () => board({
    runs: [settledRun], project: { ...board().project, tasks: idle.map((t) => (t.gate ? { ...t, state: 'ready' } : t)) },
    next: { code: 'run-check', owner: 'you', member: null, nodes: ['T-06'] },
  }),
  'check-outcome': () => board({
    runs: [settledRun], project: { ...board().project, progress: { implemented: 7, executable: 7, verified: 7, primary: 9 }, tasks: tasks.map((t) => ({ ...t, state: 'verified', claimed: false })) },
    next: { code: 'run-check', owner: 'you', member: null, nodes: ['OUT-1'] },
  }),
  taken: () => board({ runs: [], next: { code: 'reconcile', owner: 'you', member: null, nodes: ['T-04', 'T-05'] } }),
  archived: () => board({
    runs: [settledRun], project: { ...board().project, lifecycle: 'archived', tasks: idle },
    next: { code: 'plan-ended', owner: 'none', member: null, nodes: [] },
  }),
  complete: () => board({
    runs: [settledRun],
    project: { ...board().project, lifecycle: 'completed', progress: { implemented: 7, executable: 7, verified: 9, primary: 9 }, tasks: tasks.map((t) => ({ ...t, state: 'verified', claimed: false })) },
    next: { code: 'complete', owner: 'none', member: null, nodes: [] },
  }),
  partial: () => board({
    project: { ...board().project, progress: null, models: null }, problems: ['orca-partial', 'models-unknown'], unlinkedRuns: 2,
    runs: [run({ state: 'unknown', coordinator: null, members: [member('d-9', '', { seat: null, state: 'unknown', agent: null, model: null, since: null, opens: null })] })],
    next: unclear,
  }),
  unreachable: () => board({ runs: [], unlinkedRuns: null, problems: ['orca-unreachable'], next: unclear }),
  'no-workspace': () => board({ workspace: null, project: emptyProject, runs: [], next: unclear }),
  remote: () => board({ project: emptyProject, runs: [], next: unclear, problems: ['remote-workspace'] }),
  'no-plan': () => board({ project: emptyProject, runs: [], next: { code: 'no-plan', owner: 'you', member: null, nodes: [] } }),
  unreadable: () => board({ project: { ...emptyProject, state: 'unreadable' }, runs: [], next: unclear, problems: ['core-unreadable'] }),
  'unreadable-with-team': () => board({ project: { ...emptyProject, state: 'unreadable' }, problems: ['core-unreadable'] }),
  missing: () => board({ project: { ...emptyProject, state: 'unreadable' }, runs: [], next: unclear, problems: ['core-missing'] }),
  old: () => board({ observedAt: ago(6) }),
  hostile: () => board({
    workspace: { id: 'ws-a', name: evil, branch: evil },
    project: { ...board().project, title: evil, goal: evil + evil, tasks: tasks.map((t) => ({ ...t, id: t.id + hostile, title: evil })) },
    runs: [run({
      objective: evil + evil, coordinator: { ...coordinator, name: evil, model: evil, agent: evil, key: `k"${hostile}` },
      members: [member(hostile, evil, { task: evil, model: evil, opens: 'workspace', chat: evil })],
      questions: [{ id: hostile, from: hostile, text: evil + evil, askedAt: ago(1) }],
    })],
    next: { code: 'answer-question', owner: 'member', member: hostile, nodes: ['T-04' + hostile] },
  }),
}

const prompt = `あなたは Pyramid Crew の進行役です。
対象: T-04 中断したところから再開する、T-05 エラーの行を一覧で見せる

1. 計画を読み取り、ほかに作業中の担当者がいないことを確かめる。
2. 実装担当を1人ずつ、別の作業ツリーで始める。
3. 報告と実際の変更を照合してから、まとめの検証に進む。
`

export const proposal = (slots: number): Proposal => ({
  status: 'proposal', id: `proposal-${slots}`, kind: 'build',
  nodes: [
    { id: 'T-04', title: '中断したところから再開する', kind: 'implementation' },
    ...(slots > 2 ? [{ id: 'T-05', title: 'エラーの行を一覧で見せる', kind: 'implementation' }] : []),
  ],
  joinGate: { id: 'T-06', title: '100件の取り込みを通しで確かめる' },
  slots: Math.min(slots, 3),
  host: 'codex',
  seats: [
    { seat: 'coordinator', stage: null, nodeId: null, model: null, starts: 'now' },
    { seat: 'builder', stage: 'execute', nodeId: 'T-04', model: 'sonnet', starts: 'now' },
    ...(slots > 2 ? [{ seat: 'builder', stage: 'execute', nodeId: 'T-05', model: 'sonnet', starts: 'now' } as const] : []),
    { seat: 'behavior', stage: 'check', nodeId: 'T-06', model: null, starts: 'after-build' },
    { seat: 'integration', stage: 'check', nodeId: 'T-06', model: null, starts: 'after-build' },
  ],
  warnings: ['models-unknown', ...(slots > 2 ? ['needs-isolation' as const] : ['serial-only' as const]), ...(slots > 3 ? ['fewer-seats-than-asked' as const] : [])],
  prompt,
})

/** Two seats for a check: the second checker takes over the seat of the first. Nothing is built. */
export const checkProposal = (): Proposal => ({
  ...proposal(2), id: 'proposal-check', kind: 'verify', nodes: [{ id: 'T-06', title: '100件の取り込みを通しで確かめる', kind: 'audit' }], joinGate: null,
  seats: [
    { seat: 'coordinator', stage: 'check', nodeId: 'T-06', model: 'opus', starts: 'now' },
    { seat: 'behavior', stage: 'check', nodeId: 'T-06', model: 'opus', starts: 'now' },
    { seat: 'integration', stage: 'check', nodeId: 'T-06', model: 'opus', starts: 'after-build' },
  ],
  warnings: [],
})

export const hostileProposal = (): Proposal => ({
  ...proposal(3), prompt: evil + '\n' + evil, joinGate: { id: hostile, title: evil },
  nodes: [{ id: 'T-04', title: evil, kind: evil }, { id: 'T-05', title: evil, kind: evil }],
  seats: proposal(3).seats.map((seat) => ({ ...seat, model: evil })),
})

export const refusalOf = (code: Refusal['code']): Refusal => ({ status: 'refused', code, nodes: ['T-07', 'T-99'] })

export const agents: AgentChoice[] = [
  { id: 'codex', name: 'Codex', isDefault: false, models: [] },
  { id: 'claude', name: 'Claude', isDefault: true, models: [{ id: 'opus', name: 'Opus' }, { id: 'sonnet', name: 'Sonnet' }] },
]

export const launched: LaunchReply = { status: 'launched', launchId: 'abcdefabcdef' }
