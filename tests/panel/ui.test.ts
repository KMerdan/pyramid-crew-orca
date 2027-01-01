import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkProposal, hostile, proposal, scenes } from '../../dev/sample.ts'
import { html, long } from '../../panel/ui/markup.ts'
import { answerKey, canStart, groups, live, maybeOpen, nextAction, nextOwner, nextSentence, ordered, screen, turn } from '../../panel/ui/model.ts'
import { elapsed, memberState, problem, refusal, setLanguage, taskState } from '../../panel/ui/words.ts'
import { teamView } from '../../panel/ui/team.ts'
import { startView } from '../../panel/ui/start.ts'
import { createStarter } from '../../panel/start/index.ts'
import type { CoreFacts } from '../../panel/facts.ts'
import { icon, logo } from '../../panel/ui/art.ts'
import type { NextStep, Problem, Proposal, RefusalCode, TaskRow, TeamRun } from '../../panel/protocol.ts'

const draw = (scene: string) => teamView(scenes[scene](), { sections: new Map(), now: Date.now(), dismiss: null }).value

test('each empty state has its own screen, and a readable half is always shown', () => {
  for (const [scene, expected] of Object.entries({
    'no-workspace': 'no-workspace', remote: 'remote', missing: 'missing', unreadable: 'unreadable', 'no-plan': 'no-plan',
    'unreadable-with-team': 'board', unreachable: 'board', partial: 'board', working: 'board',
  })) assert.equal(screen(scenes[scene]()), expected, scene)
})

test('reported and waiting for a check never read as verified', () => {
  for (const language of ['ja', 'en'] as const) {
    setLanguage(language)
    assert.match(memberState({ state: 'reported', seat: null }), language === 'ja' ? /未検証/ : /not yet checked/)
    assert.notEqual(taskState('awaiting-check'), taskState('verified'))
  }
  setLanguage('ja')
})

test('a missing team is only reported when Orca was readable', () => {
  assert.match(draw('unreachable'), /動いているかどうかを確認できません/)
  assert.doesNotMatch(draw('unreachable'), /動いているチームはありません/)
  assert.equal(canStart(scenes.unreachable()), false)
  assert.equal(canStart(scenes.ready()), true)
  assert.equal(canStart(scenes.working()), false)
  assert.equal(canStart(scenes.uncertain()), false)
})

test('unknown values stay unknown', () => {
  assert.equal(elapsed(null, Date.now()), null)
  const page = draw('partial')
  for (const words of ['経過時間不明', 'モデル不明', '担当タスク不明', '進み具合を確認できません', '進行役を確認できません']) assert.match(page, new RegExp(words))
  assert.doesNotMatch(page, /<progress/)
})

test('elapsed time', () => {
  assert.deepEqual([0, 59, 60, 125, 1440, 4000].map((m) => elapsed(0, m * 60000)), ['1分未満', '59分', '1時間', '2時間5分', '1日', '2日'])
})

test('every next step has a sentence and an owner without codes or IDs', () => {
  const codes: NextStep['code'][] = ['answer-question', 'wait-for-team', 'review-report', 'reconcile', 'run-check', 'start-team', 'resolve-blocker', 'confirm-close', 'complete', 'plan-ended', 'no-plan', 'unknown']
  for (const language of ['ja', 'en'] as const) {
    setLanguage(language)
    for (const code of codes) for (const owner of ['you', 'coordinator', 'member', 'none'] as const) for (const known of [true, false]) {
      const board = { ...scenes.question(), next: { code, owner, member: known ? 'd-1' : 'gone', nodes: known ? ['T-04'] : ['T-99'] } }
      const text = nextSentence(board) + nextOwner(board)
      assert.ok(text.length > 8)
      assert.doesNotMatch(text, /T-\d|d-1|gone|undefined|null/)
      if (code.includes('-')) assert.ok(!text.includes(code))
    }
  }
  setLanguage('ja')
})

test('the next step offers the matching action', () => {
  assert.deepEqual(nextAction(scenes.ready()), { act: 'start' })
  assert.deepEqual(nextAction(scenes.question()), { act: 'open', key: 'launch-1', answer: true })
  assert.deepEqual(nextAction(scenes.stuck()), { act: 'open', key: 'd-1', answer: false })
  assert.equal(nextAction(scenes.complete()), null)
  assert.equal(nextAction(scenes.uncertain()), null)
  assert.deepEqual(nextAction(scenes.unreachable()), { act: 'refresh' })
  const board = scenes.question()
  const run = live(board)[0]
  assert.equal(answerKey({ ...run, coordinator: null }, run.questions[0]), 'd-1')
})

test('stuck members and tasks come first', () => {
  const { members } = scenes.working().runs[0]
  assert.equal(ordered([members[2], { ...members[0], state: 'lost' }])[0].state, 'lost')
  assert.equal(groups(scenes.working().project.tasks)[0].state, 'blocked')
  assert.equal(groups(scenes.working().project.tasks).at(-1)!.state, 'verified')
})

test('board text is always escaped', () => {
  assert.equal(html`<p title="${hostile}">${[hostile]}</p>`.value.match(/<(?!\/?p)/), null)
  assert.doesNotMatch(draw('hostile'), /<img|<script/)
  assert.doesNotMatch(long(new Map(), hostile, hostile, 5).value, /<img|<script/)
})

test('problems and refusals say what to do and stay free of internal names', () => {
  const problems: Problem[] = ['orca-cli-missing', 'orca-unreachable', 'orca-partial', 'python-missing', 'core-missing', 'core-unsupported', 'core-unreadable', 'core-changed', 'models-unknown', 'remote-workspace']
  const refusals: RefusalCode[] = ['no-workspace', 'remote-workspace', 'no-plan', 'core-unreadable', 'intent-inactive', 'nothing-ready', 'work-in-progress', 'team-running', 'stale', 'agent-unavailable', 'invalid']
  for (const language of ['ja', 'en'] as const) {
    setLanguage(language)
    const all = [...problems.map(problem), ...refusals.map(refusal)]
    for (const { title, body } of all) {
      assert.ok(title && body)
      assert.doesNotMatch(title + body, /\bcore\b|dispatch|\bRun\b|worker|claim|intent|proposalId/i)
    }
    assert.equal(new Set(refusals.map((code) => refusal(code).title)).size, refusals.length)
  }
  setLanguage('ja')
})

test('real proposals of the starter are drawn completely', async () => {
  const row = (id: string, kind: string, stage: TaskRow['stage'], state: TaskRow['state'] = 'ready'): TaskRow =>
    ({ id, title: `Title of ${id}`, kind, stage, state, gate: kind === 'audit', claimed: false })
  const work = [row('T01', 'implementation', 'execute'), row('T02', 'implementation', 'execute')]
  const gate = row('G01', 'audit', 'check', 'blocked')
  const facts = (over: Partial<CoreFacts>): CoreFacts => ({
    root: '/work', runtime: '/core', context: { id: 'c', planId: 'p', planRevision: 1, graphVersion: 1 },
    lifecycle: 'active', title: 'Plan', goal: null, progress: { implemented: 0, executable: 3, verified: 0, primary: 3 },
    tasks: [...work, gate], groups: [{ ids: ['T01', 'T02'], joinGate: 'G01', isolation: 'separate-worktrees' }],
    serial: [], pendingAudits: ['G01'], checkable: [], blockers: [], onHold: [], closureReady: false, models: null, ...over,
  })
  const plans = [
    facts({}),
    facts({ tasks: [work[0], gate], groups: [], serial: ['T01'], models: { host: 'codex', roles: { plan: 'a', execute: 'b', check: 'c', advise: 'd' } } }),
    facts({ tasks: [row('T01', 'contract', 'plan'), gate], groups: [], serial: ['T01'] }),
    facts({ tasks: [row('T01', 'research', 'advise'), gate], groups: [], serial: ['T01'] }),
    facts({ tasks: [{ ...work[0], state: 'awaiting-check' }, { ...gate, state: 'ready' }], groups: [], serial: [], checkable: [{ id: 'T01', title: 'Title of T01', kind: 'implementation' }] }),
  ]
  for (const core of plans) {
    const starter = createStarter({
      cli: async () => ({ agents: [] }), readCore: async () => ({ state: 'ready', facts: core }),
      store: { list: async () => [], put: async () => {} }, teamRunning: async () => false, pluginDir: '/plugin', now: () => 0,
    })
    const proposal = await starter.propose({ id: 'w', name: 'w', branch: 'main', path: '/work', isLocal: true }, 3)
    assert.equal(proposal.status, 'proposal', JSON.stringify(proposal))
    const page = startView({ slots: 3, proposal, agents: [{ id: 'codex', name: 'Codex', isDefault: true, models: [] }], agent: 'codex', picked: false, model: null, launch: 'idle' }, new Map(), () => null, 'CSV').value
    const [before, after] = [page.slice(0, page.indexOf('<pre')), page.slice(page.indexOf('</pre>'))]
    assert.match(before, /Title of/)
    assert.doesNotMatch(before + after, /undefined|null|NaN|<b><\/b>|<bdi><\/bdi>|\/plugin|\/work/)
    assert.ok(proposal.status === 'proposal' && before.split('class="bot').length - 1 === proposal.seats.length)
  }
})

test('warns only about an agent that cannot use the recorded models', () => {
  const proposal: Proposal = {
    status: 'proposal', id: 'p', kind: 'build', nodes: [{ id: 'T01', title: 'Work', kind: 'implementation' }],
    joinGate: null, slots: 3, seats: [{ seat: 'coordinator', stage: 'execute', nodeId: 'T01', model: 'sonnet', starts: 'now' }],
    host: 'claude', warnings: [], prompt: 'text',
  }
  const warned = (agent: string) => startView({
    slots: 3, proposal, agents: [{ id: agent, name: agent, isDefault: true, models: [] }], agent, picked: true, model: null, launch: 'idle',
  }, new Map(), () => null, 'CSV').value.includes('class="caution"')
  assert.deepEqual(['claude', 'claude-agent-teams', 'codex'].map(warned), [false, false, true])
})

test('idle is rest for a coordinator and a missing report for a worker', () => {
  assert.equal(memberState({ state: 'idle', seat: 'coordinator' }), 'チームの報告待ち')
  for (const seat of ['builder', null] as const) assert.equal(memberState({ state: 'idle', seat }), '報告なしで停止')
  const page = draw('idle')
  assert.match(page, /member-resting/)
  assert.doesNotMatch(page, /返答待ち|未回答の質問/)
})

test('locked tasks are folded, neutral and apart from blocked ones', () => {
  const page = draw('working')
  assert.match(page, /data-section="tasks:blocked" open/)
  assert.match(page, /data-section="tasks:locked" >/)
  assert.notEqual(taskState('locked'), taskState('blocked'))
})

test('buttons name what Orca really shows', () => {
  const page = draw('idle')
  assert.match(page, /ミナトのターミナルを開く/)
  assert.match(page, /ソラのワークスペースを開く/)
  assert.doesNotMatch(Object.keys(scenes).filter((scene) => scene !== 'hostile').map(draw).join(''), /チャットを開く|チャットで答える/)
  const board = scenes.working()
  // The reader's name for it is English. The seat is what the owner knows.
  board.runs[0].coordinator!.name = 'Coordinator'
  assert.doesNotMatch(teamView(board, { sections: new Map(), now: Date.now(), dismiss: null }).value, /Coordinator/)
})

test('an unknown number of other teams is never shown as a number', () => {
  const board = { ...scenes.working(), unlinkedRuns: null }
  assert.doesNotMatch(teamView(board, { sections: new Map(), now: Date.now(), dismiss: null }).value, /null|分からないチーム/)
})

const focus = (scene: string) => draw(scene).match(/<section class="focus.*?<\/section>/s)![0]

test('not knowing is never shown as nothing to do', () => {
  for (const scene of ['unreachable', 'partial']) {
    assert.equal(turn(scenes[scene]()), 'unclear', scene)
    const card = focus(scene)
    assert.match(card, /owner-unclear/)
    assert.match(card, /確認できません/)
    assert.doesNotMatch(card, /対応は不要|owner-none/)
    assert.ok(card.includes(icon('unknown')) && !card.includes(icon('check')))
  }
  // Its sentence asks the owner to look, so it is the owner's turn.
  assert.equal(turn(scenes.uncertain()), 'you')
  assert.match(focus('complete'), /owner-none/)
})

test('an archived plan is over, not complete', () => {
  const page = draw('archived')
  assert.match(focus('archived'), /もう動いていません/)
  assert.doesNotMatch(page, /完了しました|対応は不要|owner-none/)
  assert.ok(!focus('archived').includes(icon('check')))
  assert.equal(nextAction(scenes.archived()), null)
  assert.doesNotMatch(page, /data-act="start"/)
})

test('a check is ready without a claim that anything was built', () => {
  assert.equal(nextSentence(scenes.check()), '「100件の取り込みを通しで確かめる」を検証できます。')
  assert.equal(nextSentence(scenes['check-outcome']()), '次の検証を始められます。')
  for (const scene of ['check', 'check-outcome']) assert.deepEqual(nextAction(scenes[scene]()), { act: 'start' })
})

test('a task that someone holds is not called unfinished, and no team is offered for it', () => {
  const board = scenes.taken()
  assert.match(nextSentence(board), /担当がいます。作業中かもしれない/)
  assert.equal(canStart(board), false)
  assert.doesNotMatch(draw('taken'), /途中の作業|data-act="start"/)
  const paused = { ...board, project: { ...board.project, tasks: board.project.tasks.map((task) => ({ ...task, state: 'paused' as const, claimed: false })) } }
  assert.match(nextSentence(paused), /一時停止中/)
})

test('a stopped team without a known member is still a stopped team', () => {
  const board = scenes.stalled()
  board.next = { code: 'reconcile', owner: 'you', member: null, nodes: [] }
  assert.match(nextSentence(board), /チームが止まっています/)
})

test('only a build has members who join after it', () => {
  const page = (proposal: Proposal) => startView({ slots: 2, proposal, agents: [], agent: null, picked: false, model: null, launch: 'idle' }, new Map(), () => null, 'CSV').value
  assert.match(page(proposal(3)), /実装のあとに加わる/)
  assert.match(page(checkProposal()), /あとから加わる/)
  assert.doesNotMatch(page(checkProposal()), /実装のあと/)
})

test('the button stands under what the brief calls approved by the owner', () => {
  const page = (kind: Proposal['kind'], language: 'ja' | 'en') => {
    setLanguage(language)
    return startView({ slots: 2, proposal: { ...proposal(3), kind }, agents: [], agent: null, picked: false, model: null, launch: 'idle' }, new Map(), () => null, 'CSV <x>').value
  }
  assert.match(page('build', 'en'), /change files in <b><bdi>CSV &lt;x&gt;<\/bdi><\/b> and update the plan[\s\S]*original project folder and not a copy[\s\S]*ask you before it pushes, merges[\s\S]*data-act="launch"/)
  assert.match(page('verify', 'ja'), /検証を行い、その作業と判定を計画に記録します。[\s\S]*元のプロジェクトであることも確認[\s\S]*data-act="launch"/)
  assert.doesNotMatch(page('verify', 'en'), /change files/)
  setLanguage('ja')
})

test('a team from elsewhere whose coordinator Orca does not list is named before a start', () => {
  const board = scenes.stalled()
  const [run] = board.runs
  const as = (change: Partial<TeamRun>, lead: 'lost' | 'idle', member: 'idle' | 'reported') => maybeOpen({ ...board, runs: [{
    ...run, state: 'settled', launchId: null, coordinator: { ...run.coordinator!, state: lead },
    members: [{ ...run.coordinator!, key: 'd-9', seat: null, state: member }], ...change }] })
  assert.equal(as({}, 'lost', 'idle'), true)
  assert.equal(as({}, 'lost', 'reported'), false, 'everybody reported')
  assert.equal(as({}, 'idle', 'idle'), false, 'its coordinator is there')
  assert.equal(as({ launchId: 'launch-1' }, 'lost', 'idle'), false, 'a team from here holds its claims')
  assert.equal(as({ state: 'stalled' }, 'lost', 'idle'), false, 'a live team blocks the start anyway')
  const page = (open: boolean) => startView({ slots: 2, proposal: { ...proposal(3), warnings: [] }, agents: [], agent: null, picked: false, model: null, launch: 'idle' }, new Map(), () => null, 'CSV', open).value
  assert.match(page(true), /始める前に[\s\S]*前のチームは、終わっていないかもしれません[\s\S]*data-act="launch"/)
  assert.doesNotMatch(page(false), /始める前に/)
})

test('the header wears the mark of Crew, not the pyramid of Monitor', () => {
  assert.equal(logo.split('<path').length - 1, 2)   // one layer, and the two chevrons
  assert.doesNotMatch(logo, /#/)                    // colours come from the theme
})

test('a coordinator at a prompt comes before the question of a worker', () => {
  const board = scenes.question()
  board.next = { code: 'answer-question', owner: 'you', member: 'launch-1', nodes: [] }
  assert.match(nextSentence(board), /^進行役が返答を待っています/)
  assert.deepEqual(nextAction(board), { act: 'open', key: 'launch-1', answer: true })
  board.next.member = 'd-1'
  assert.match(nextSentence(board), /^ミナトの質問に答えてください/)
  board.next.member = null
  assert.match(nextSentence(board), /^ミナトの質問に答えてください/)
})

test('a check that failed is not offered again as if it were new', () => {
  const board = scenes.ready()
  const gate = board.project.tasks.find((row) => row.gate)!
  board.next = { code: 'run-check', owner: 'you', member: null, nodes: [gate.id] }
  const state = (value: TaskRow['state']) => { board.project.tasks = board.project.tasks.map((row) => row.id === gate.id ? { ...row, state: value } : row) }
  state('ready')
  assert.match(nextSentence(board), /検証できます/)
  assert.deepEqual(nextAction(board), { act: 'start' })
  state('needs-rework')
  assert.match(nextSentence(board), /合格しませんでした/)
  assert.equal(nextAction(board), null)
})

test('a blocked task that a chat holds is called stuck', () => {
  const board = scenes.ready()
  const blocked = board.project.tasks.find((row) => row.state === 'blocked')!
  board.next = { code: 'reconcile', owner: 'you', member: null, nodes: [blocked.id] }
  assert.match(nextSentence(board), /止まっています。担当しているチャット/)
})

test('an unread team that was not started here is never told to be closed', () => {
  const page = (state: TeamRun['state']) => {
    const board = scenes.stalled()
    board.runs = [{ ...board.runs[0], state, link: 'workers', launchId: null, dismissable: false }]
    return teamView(board, { sections: new Map(), now: Date.now(), dismiss: null }).value
  }
  assert.match(page('unknown'), /動いているか確認できません/)
  assert.doesNotMatch(page('unknown'), /閉じてください/)
  assert.match(page('stalled'), /進行役のチャットを閉じてください/)
})
