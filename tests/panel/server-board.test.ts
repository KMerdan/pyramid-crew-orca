import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runTag, seatTag, type LaunchRecord } from '../../panel/facts.ts'
import { clean, reduceBoard } from '../../panel/server/board.ts'
import type { BoardReading } from '../../panel/server/core.ts'
import { instant, readOrca, workerState } from '../../panel/server/readings.ts'
import {
  agent, AWAY, CHILD, core, HERE, hex, LAUNCH, launch, NOW, orca, place, question, row, run, task, worker, workspace, world, type World,
} from './server-fixture.ts'

async function board(now: Partial<World>, options: { core?: BoardReading; launches?: LaunchRecord[]; started?: string[]; at?: string } = {}) {
  const { cli, calls } = orca(world(now))
  const launches = options.launches ?? []
  const here = workspace(options.at)
  const reading = await readOrca(cli, here, launches)
  const { board } = reduceBoard({
    workspace: here, core: options.core ?? { state: 'none' }, orca: reading, launches, started: new Set(options.started), now: NOW,
  })
  const text = JSON.stringify(board)
  assert.doesNotMatch(text, /SECRET|CTX-|\/Users\/|structworker|someone/, 'private text reached the board')
  assert.ok(!calls.some((call) => call.startsWith('orchestration check')))
  return { board, calls, run: board.runs[0], members: board.runs.flatMap((one) => one.members.map((member) => member.state)) }
}

test('a worker here or in a direct child ties its Run to this workspace', async () => {
  const here = await board({ workers: [worker(1)], tasks: { 1: [task(1)] } })
  assert.deepEqual([here.run.link, here.run.state, here.members], ['workers', 'active', ['working']])
  assert.deepEqual([here.run.members[0].since, here.run.coordinator?.state], [Date.parse('2027-01-01T03:10:00Z'), 'working'])
  const child = await board({ workers: [worker(1, { at: CHILD })], tasks: { 1: [task(1)] } })
  assert.equal(child.run.members.length, 1)
  const grandchild = await board({ workers: [worker(1, { at: AWAY })], places: [place(HERE), place(CHILD, HERE), place(AWAY, CHILD)] })
  assert.equal(grandchild.board.runs.length, 0)
})

test('Runs of other workspaces stay unread and only unplaced Runs are counted', async () => {
  const { board: result, calls } = await board({
    runs: [run(1, 'SECRET elsewhere'), run(2, 'SECRET nowhere'), run(3)], workers: [worker(1, { at: AWAY }), worker(3, { run: 3 })], tasks: { 3: [task(3)] },
  })
  assert.deepEqual([result.runs.map((one) => one.id), result.unlinkedRuns], [[`run_${hex(3)}`], 1])
  assert.ok(!calls.some((call) => call.includes(`run_${hex(1)}`) || call.includes(`run_${hex(2)}`)))
})

test('members of the same Run in another workspace stay out, with their questions', async () => {
  const { run: team } = await board({
    workers: [worker(1), worker(2, { at: AWAY })], tasks: { 1: [task(1), task(2, 'dispatched', { title: 'SECRET' })] },
    questions: { 1: [question(1, 2, { text: 'SECRET' })] },
  })
  assert.deepEqual([team.members.length, team.questions, team.state], [1, [], 'active'])
})

test('a launch tag ties a Run only through its stored record and never reaches the panel', async () => {
  const tagged = { runs: [run(1, `Ship it ${runTag(LAUNCH)} now`)], workers: [worker(1)], tasks: { 1: [task(1)] } }
  const mine = await board(tagged, { launches: [launch()] })
  assert.deepEqual([mine.run.link, mine.run.objective, mine.run.coordinator?.key, mine.board.runs.length], ['launched', 'Ship it now', LAUNCH, 1])
  assert.equal((await board(tagged)).run.link, 'workers')
  assert.equal((await board({ runs: tagged.runs })).board.unlinkedRuns, 1)
  const theirs = await board({ ...tagged, workers: [worker(1, { at: AWAY })] }, { launches: [launch({ workspaceId: AWAY })] })
  assert.deepEqual([theirs.board.runs, theirs.board.unlinkedRuns], [[], 0])
})

test('a Run without workers is a team that is forming, not a finished one', async () => {
  const tagged = { runs: [run(1, runTag(LAUNCH))] }
  assert.equal((await board(tagged, { launches: [launch()] })).run.state, 'starting')
  assert.equal((await board({ ...tagged, agents: [agent('boss', 'waiting')] }, { launches: [launch()] })).run.state, 'waiting')
  const quiet = await board({ ...tagged, agents: [agent('boss', 'done')] }, { launches: [launch()] })
  assert.deepEqual([quiet.run.state, quiet.run.coordinator?.state, quiet.board.next.code, quiet.board.next.owner], ['stalled', 'idle', 'reconcile', 'you'])
  const gone = await board({ ...tagged, agents: [] }, { launches: [launch()] })
  assert.deepEqual([gone.run.state, gone.run.coordinator?.state], ['settled', 'lost'])
})

test('a launch without a Run shows what is known and only the owner can settle a lost one', async () => {
  const view = async (now: Partial<World>, record: Partial<LaunchRecord>, started: string[] = []) => {
    const { board: result } = await board({ runs: [], ...now }, { launches: [launch(record)], started })
    return result.runs.map((one) => [one.id, one.state, one.dismissable])
  }
  assert.deepEqual(await view({}, {}), [[LAUNCH, 'starting', false]])
  assert.deepEqual(await view({ agents: [agent('boss', 'waiting')] }, {}), [[LAUNCH, 'waiting', false]])
  assert.deepEqual(await view({ agents: [agent('boss', 'done')] }, {}), [[LAUNCH, 'stalled', true]])
  assert.deepEqual(await view({ agents: [] }, {}), [[LAUNCH, 'unknown', true]])
  assert.deepEqual(await view({ agents: [] }, { at: NOW - 5000 }), [[LAUNCH, 'starting', false]])
  assert.deepEqual(await view({}, { status: 'uncertain', sessionId: null }), [[LAUNCH, 'unknown', true]])
  assert.deepEqual(await view({}, { status: 'starting', sessionId: null }, [LAUNCH]), [[LAUNCH, 'starting', false]])
  assert.deepEqual(await view({}, { status: 'starting', sessionId: null }), [[LAUNCH, 'unknown', true]], 'left by an earlier worker process')
  assert.deepEqual(await view({}, { status: 'failed' }), [])
  for (const agents of [[], [agent('boss', 'done')]]) assert.deepEqual(await view({ agents }, { status: 'dismissed' }), [])
  // Cleared by the owner, and then its chat went on.
  assert.deepEqual(await view({}, { status: 'dismissed' }), [[LAUNCH, 'starting', false]])
  assert.deepEqual(await view({ agents: [agent('boss', 'waiting')] }, { status: 'dismissed' }), [[LAUNCH, 'waiting', false]])
  assert.deepEqual(await view({ fail: { 'agent list': 'x' } }, {}), [[LAUNCH, 'unknown', false]])
  for (const list of ['run-list', 'worker-list']) {
    assert.deepEqual(await view({ agents: [agent('boss', 'done')], fail: { [`orchestration ${list}`]: 'x' } }, {}), [[LAUNCH, 'unknown', false]])
  }
  assert.deepEqual(await view({ fail: { 'orchestration run-list': 'x' } }, { status: 'uncertain', sessionId: null }), [[LAUNCH, 'unknown', false]])
})

test('reported is never more than reported', async () => {
  const { run: team } = await board({
    workers: [worker(1, { state: 'succeeded' })], tasks: { 1: [task(1, 'completed', { done: '2027-01-01 03:40:00' })] }, agents: [agent('boss', 'done')],
  })
  assert.deepEqual([team.members[0].state, team.members[0].since, team.state, team.coordinator?.state], ['reported', Date.parse('2027-01-01T03:40:00Z'), 'settled', 'idle'])
})

test('Orca states that disagree are unknown', () => {
  assert.deepEqual([
    ['starting', 'pending', 'live'], ['ready', 'dispatched', 'live'], ['ready', 'dispatched', 'exited'], ['ready', 'dispatched', undefined],
    ['succeeded', 'completed', 'exited'], ['failed', 'failed', 'exited'], ['ready', 'circuit_broken', 'live'], ['succeeded', 'failed', 'exited'],
    ['failed', 'completed', 'exited'], ['stopped', 'failed', 'exited'], ['abandoned', 'dispatched', 'live'], ['start_unknown', 'dispatched', 'live'],
    ['stop_unknown', 'dispatched', 'live'], ['unsupervised', 'completed', undefined], ['new-state', 'dispatched', 'live'],
  ].map(([a, b, c]) => workerState(a!, b!, c)), [
    'starting', 'working', 'lost', 'unknown', 'reported', 'failed', 'failed', 'unknown', 'unknown', 'failed', 'lost', 'unknown', 'unknown', 'reported', 'unknown',
  ])
})

test('duplicate rows count once and contradicting rows are unknown', async () => {
  const same = await board({ workers: [worker(1), worker(1)], tasks: { 1: [task(1)] } })
  assert.deepEqual(same.members, ['working'])
  const differ = await board({ workers: [worker(1), worker(1, { state: 'succeeded' })], tasks: { 1: [task(1)] } })
  assert.deepEqual([differ.members, differ.run.state, differ.board.next.code], [['unknown'], 'unknown', 'unknown'])
  const moved = worker(1)
  moved.resource.worktreeId = AWAY
  assert.equal((await board({ workers: [moved] })).board.runs.length, 0, 'two different workspaces prove nothing')
})

test('only the latest dispatch of a task is a member', async () => {
  const retried = { workers: [worker(2, { task: 1 }), worker(1, { task: 1, state: 'failed', dispatch: 'failed' })], tasks: { 1: [task(1, 'dispatched', { dispatch: 2 })] } }
  assert.deepEqual((await board(retried)).run.members.map((one) => [one.key, one.state]), [[`ctx_${hex(2)}`, 'working']])
  const settled = { ...retried, tasks: { 1: [task(1, 'completed', { done: '2027-01-01 03:40:00' })] }, latest: { 1: { dispatch: 1 } } }
  assert.deepEqual((await board(settled)).run.members.map((one) => one.key), [`ctx_${hex(1)}`])
  const unread = await board({ ...settled, fail: { 'orchestration dispatch-show': 'x' } })
  assert.deepEqual([unread.members, unread.board.problems], [['unknown', 'unknown'], ['orca-partial']])
})

test('a question counts only from the dispatch that is asking now', async () => {
  const now = { workers: [worker(2, { task: 1 })], tasks: { 1: [task(1, 'dispatched', { dispatch: 2 })] } }
  const current = await board({ ...now, questions: { 1: [question(1, 2, { task: 1, text: 'See /Users/someone/plan.md?' })] } })
  assert.deepEqual(current.run.questions.map((one) => [one.from, one.text]), [[`ctx_${hex(2)}`, 'See …/plan.md?']])
  assert.deepEqual([current.members, current.run.state], [['waiting'], 'waiting'])
  const old = await board({ ...now, questions: { 1: [question(1, 1, { task: 1 })] } })
  assert.deepEqual([old.run.questions, old.run.state], [[], 'active'])
  const late = await board({ workers: [worker(1, { state: 'succeeded' })], tasks: { 1: [task(1, 'completed')] }, questions: { 1: [question(1, 1)] } })
  assert.deepEqual(late.run.questions, [])
  const forged = question(1, 2, { task: 1 })
  forged.from_handle = `dispatch:ctx_${hex(7)}`
  assert.deepEqual((await board({ ...now, questions: { 1: [forged] } })).run.questions, [])
})

test('an unmatched question shows without an asker in a launched Run only', async () => {
  const asked = { ...question(1, 5), payload: '{}' }
  const tagged = { runs: [run(1, runTag(LAUNCH))], workers: [worker(1)], tasks: { 1: [task(1)] }, questions: { 1: [asked] } }
  assert.deepEqual((await board(tagged, { launches: [launch()] })).run.questions.map((one) => one.from), [null])
  assert.deepEqual((await board({ workers: [worker(1)], tasks: { 1: [task(1)] }, questions: { 1: [asked] } })).run.questions, [])
})

test('a worker at a prompt waits, and one that ended its turn is idle', async () => {
  const now = { workers: [worker(1)], tasks: { 1: [task(1)] } }
  const prompt = await board({ ...now, waits: [1] })
  assert.deepEqual([prompt.members, prompt.board.next], [['waiting'], { code: 'answer-question', owner: 'you', member: `ctx_${hex(1)}`, nodes: [] }])
  const idle = await board({ ...now, agents: [agent('boss'), agent('session-1', 'done')] })
  assert.deepEqual([idle.members, idle.board.next.code], [['idle'], 'wait-for-team'])
  const nobody = await board({ ...now, agents: [agent('boss', 'done'), agent('session-1', 'done')] })
  assert.deepEqual([nobody.run.state, nobody.run.coordinator?.state, nobody.board.next],
    ['stalled', 'idle', { code: 'reconcile', owner: 'you', member: `ctx_${hex(1)}`, nodes: [] }])
  const normal = await board({ ...now, agents: [agent('boss', 'done'), agent('session-1')] })
  assert.deepEqual([normal.run.state, normal.run.coordinator?.state, normal.board.next.code], ['active', 'idle', 'wait-for-team'])
  const asked = await board({ ...now, agents: [agent('boss', 'done'), agent('session-1', 'done')], questions: { 1: [question(1, 1)] } })
  assert.deepEqual([asked.members, asked.run.state, asked.board.next.code], [['waiting'], 'waiting', 'answer-question'])
  const unread = await board({ ...now, agents: [agent('session-1', 'done')], fail: { 'orchestration dispatch-show': 'x' } })
  assert.deepEqual([unread.members, unread.run.state, unread.board.next.code], [['idle'], 'unknown', 'unknown'])
  assert.deepEqual((await board({ ...now, agents: [agent('boss'), agent('session-1', 'blocked')] })).members, ['waiting'])
})

test('one failed Orca read leaves the rest of the board and never an empty answer', async () => {
  const now = { workers: [worker(1)], tasks: { 1: [task(1)] } }
  const inbox = await board({ ...now, fail: { 'orchestration inbox': 'x' } }, { core: core({ serial: ['TASK-9'], tasks: [row('TASK-9', 'ready')] }) })
  assert.deepEqual([inbox.board.problems, inbox.members, inbox.run.state, inbox.board.next.code, inbox.board.project.state],
    [['orca-partial'], ['working'], 'unknown', 'unknown', 'ready'])
  const workers = await board({ ...now, fail: { 'orchestration worker-list': 'x' } }, { core: core({ serial: ['TASK-9'] }) })
  assert.deepEqual([workers.board.problems, workers.board.next.code], [['orca-partial'], 'unknown'])
  const family = await board({ ...now, places: [] })
  assert.deepEqual([family.board.problems, family.members], [['orca-partial'], ['working']])
  const down = await board({ fail: { '': 'runtime_unavailable' } }, { core: core() })
  assert.deepEqual([down.board.problems, down.board.next.code, down.board.project.title], [['orca-unreachable'], 'unknown', 'Plan'])
  assert.deepEqual([down.board.unlinkedRuns, workers.board.unlinkedRuns, inbox.board.unlinkedRuns], [null, null, 0])
  assert.deepEqual((await board({ fail: { '': 'cli_missing' } })).board.problems, ['orca-cli-missing'])
})

test('a task names its node only when exactly one is meant', async () => {
  const facts = core({ tasks: [row('TASK-1', 'working'), row('TASK-10', 'ready')] })
  const node = async (title: string) => (await board({ workers: [worker(1)], tasks: { 1: [task(1, 'dispatched', { title })] } }, { core: facts })).run.members[0].nodeId
  assert.deepEqual([await node('Build TASK-10'), await node('TASK-1: parser'), await node('TASK-1 and TASK-10'), await node('SUBTASK-1')],
    ['TASK-10', 'TASK-1', null, null])
})

test('seat and node come from the tag, which no text keeps', async () => {
  const facts = core({ tasks: [row('TASK-1', 'working'), row('TASK-2', 'ready')] })
  const member = async (title: string, line?: string) => {
    const { run: team } = await board({ workers: [worker(1)], tasks: { 1: [task(1, 'dispatched', { title, line })] },
      agents: [agent('boss'), agent('session-1', 'working', { title })] }, { core: facts })
    const [one] = team.members
    assert.doesNotMatch(JSON.stringify(team), /\[seat/)
    return [one.seat, one.nodeId, one.task, one.chat]
  }
  assert.deepEqual(await member(`After TASK-1 ${seatTag('builder', 'TASK-2')}`), ['builder', 'TASK-2', 'After TASK-1', 'After TASK-1'])
  assert.deepEqual(await member(`Check TASK-1 ${seatTag('integration', null)}`), ['integration', null, 'Check TASK-1', 'Check TASK-1'])
  assert.deepEqual(await member('Short', `Long first line ${seatTag('verifier', 'TASK-1')}`), ['verifier', 'TASK-1', 'Short', 'Short'])
  assert.deepEqual(await member(`Cut ${seatTag('builder', 'TASK-2')}`.slice(0, -4) + '…', `Cut ${seatTag('builder', 'TASK-2')}`), ['builder', 'TASK-2', 'Cut', 'Cut'])
  assert.deepEqual(await member(`Other ${seatTag('builder', 'TASK-9')}`), ['builder', null, 'Other', 'Other'])
  for (const unknown of ['boss', 'coordinator', 'constructor']) {
    assert.deepEqual(await member(`Do TASK-1 [seat:${unknown} TASK-2]`), [null, 'TASK-1', 'Do TASK-1', 'Do TASK-1'])
  }
})

test('unread and long plans stay honest', async () => {
  const gone = await board({}, { core: { state: 'unreadable', problem: 'core-changed' } })
  assert.deepEqual([gone.board.project.state, gone.board.problems, gone.board.next.code], ['unreadable', ['core-changed'], 'unknown'])
  const plain = await board({}, { core: core({ models: null }) })
  assert.deepEqual([plain.board.project.models, plain.board.problems], [null, ['models-unknown']])
  const tasks = Array.from({ length: 250 }, (_, n) => row(`TASK-${n}`, n < 200 ? 'verified' : 'ready'))
  const { project } = (await board({}, { core: core({ tasks }) })).board
  assert.deepEqual([project.tasks.length, project.tasksOmitted, project.tasks.filter((one) => one.state === 'ready').length], [200, 50, 50])
})

test('no workspace and a remote one read nothing', () => {
  const view = (ws: ReturnType<typeof workspace> | null) => reduceBoard({ workspace: ws, core: { state: 'none' }, orca: null, launches: [], started: new Set(), now: NOW }).board
  assert.equal(view(null).workspace, null)
  const remote = view({ ...workspace(), isLocal: false })
  assert.deepEqual([remote.problems, remote.next.code], [['remote-workspace'], 'unknown'])
})

test('private parts of agent text are removed', () => {
  const folders = { workspace: '/Users/someone/here', home: '/Users/someone' }
  assert.equal(clean('in /Users/ann/a/b.ts, ~/x/y.md and /Users/ann', 400, folders), 'in …/b.ts, …/y.md and …')
  assert.equal(clean('use GUARD-TASK-DF6AA16C47171C22 for a/b and 1/2', 400, folders), 'use … for a/b and 1/2')
  assert.equal(clean('x'.repeat(20), 10, folders).length, 10)
  assert.equal(instant('2027-01-01 03:00:00'), instant('2027-01-01T03:00:00Z'))
  assert.equal(instant('later'), null)
})
