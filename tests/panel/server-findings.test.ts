// The reproductions of the independent check of 0.4.0. Numbers are its findings.
import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { test } from 'node:test'
import { runTag, seatTag, type LaunchRecord } from '../../panel/facts.ts'
import { clean, reduceBoard } from '../../panel/server/board.ts'
import type { BoardReading } from '../../panel/server/core.ts'
import { maybeOpen } from '../../panel/ui/model.ts'
import { readOrca } from '../../panel/server/readings.ts'
import {
  agent, AWAY, CHILD, core, HERE, hex, LAUNCH, launch, NOW, orca, place, question, row, run, task, worker, workspace, world, type World,
} from './server-fixture.ts'

async function board(now: Partial<World>, facts: BoardReading = { state: 'none' }, launches: LaunchRecord[] = []) {
  const { cli, calls } = orca(world(now))
  const reading = await readOrca(cli, workspace(), launches)
  const { board } = reduceBoard({ workspace: workspace(), core: facts, orca: reading, launches, started: new Set(), now: NOW })
  const { code, owner, member } = board.next
  return { board, calls, run: board.runs[0], next: [code, owner, member], text: JSON.stringify(board) }
}
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString()
const sql = (minutes: number) => at(minutes).slice(0, 19).replace('T', ' ')
const lead = (state: string, minutes: number) => agent('boss', state, { updated: at(minutes) })
const KEY = `ctx_${hex(1)}`
const tagged = [run(1, `Build it ${runTag(LAUNCH)}`)]
const both = launch({ nodes: ['TASK-101', 'TASK-102'] })
const reported = (minutes: number, title = 'Build TASK-102') => ({
  runs: tagged, workers: [worker(1, { state: 'succeeded' })], tasks: { 1: [task(1, 'completed', { title, done: sql(minutes) })] },
})
const gates = [{ id: 'GATE-290', covers: ['TASK-101', 'TASK-102'] }, { id: 'GATE-999', covers: ['GATE-290', 'TASK-101', 'TASK-102'] }]
const implemented = core({ gates, tasks: [row('TASK-101', 'awaiting-check'), row('TASK-102', 'awaiting-check')],
  checkable: [{ id: 'TASK-101', title: '', kind: 'implementation' }] })

test('2: a team whose checks are open is not over, whatever its members did', async () => {
  const quiet = { ...reported(-10), agents: [lead('done', -2)] }
  const state = async (facts: BoardReading, record = both) => { const { run: team } = await board(quiet, facts, [record]); return [team.state, team.dismissable, team.launchId] }
  assert.deepEqual(await state(implemented), ['stalled', true, LAUNCH])
  assert.deepEqual(await state(core({ gates, verified: ['TASK-101', 'TASK-102'] })), ['stalled', true, LAUNCH], 'the joint gate is open')
  assert.deepEqual(await state(core({ gates, verified: ['TASK-101', 'TASK-102', 'GATE-290'] })), ['settled', false, LAUNCH])
  assert.deepEqual(await state(core({ gates, verified: ['TASK-101'] }), { ...both, nodes: ['TASK-101'] }), ['settled', false, LAUNCH], 'Core names no gate for one task')
  assert.deepEqual(await state(core({ verified: ['OUTCOME-010'] }), { ...both, nodes: ['OUTCOME-010'] }), ['settled', false, LAUNCH])
  const other = implemented.state === 'ready' ? core({ ...implemented.facts, context: { ...implemented.facts.context, planId: 'PLAN-002' } }) : implemented
  assert.deepEqual(await state(other), ['settled', false, LAUNCH])
  for (const unread of [{ state: 'none' }, { state: 'unreadable', problem: 'core-changed' }] as BoardReading[]) assert.equal((await state(unread))[0], 'stalled')
  assert.deepEqual(await state(implemented, { ...both, status: 'dismissed' }), ['settled', false, LAUNCH])
  assert.equal((await board({ ...quiet, agents: [] }, implemented, [both])).run.state, 'settled', 'its chat is gone')
  assert.deepEqual((await board(quiet, implemented, [both])).next, ['reconcile', 'you', LAUNCH])
})

test('2: a report that Orca is just delivering keeps the team active', async () => {
  const fresh = await board({ ...reported(-1), agents: [lead('done', -20)] }, implemented, [both])
  assert.deepEqual([fresh.run.state, fresh.next], ['active', ['review-report', 'coordinator', KEY]])
  const elsewhere = await board({ ...reported(-1), runs: [run(1)], agents: [lead('done', -20)] })
  assert.equal(elsewhere.run.state, 'active')
})

test('2, 9: a dismissed team comes back when somebody works or asks in it', async () => {
  const gone = { ...both, status: 'dismissed' } as const
  const busy = { runs: tagged, workers: [worker(1)], tasks: { 1: [task(1)] }, agents: [lead('done', -2)] }
  assert.equal((await board(busy, implemented, [gone])).run.state, 'active')
  assert.equal((await board({ ...busy, questions: { 1: [question(1, 1)] } }, implemented, [gone])).run.state, 'waiting')
  assert.equal((await board({ ...reported(-10), agents: [lead('working', 0)] }, implemented, [gone])).run.state, 'active')
  assert.equal((await board({ ...busy, workers: [worker(1, { live: 'unverifiable' })] }, implemented, [gone])).run.state, 'settled')
})

test('3: a copied tag brings nothing from another workspace', async () => {
  const forged = { ...run(2, `SECRET-B goal ${runTag(LAUNCH)}`) }
  const inB = { workers: [worker(2, { run: 2, at: AWAY })], tasks: { 2: [task(2, 'dispatched', { title: 'SECRET-B work' })] },
    questions: { 2: [question(2, 2, { run: 2, text: 'SECRET-B question' })] } }
  for (const record of [launch(), launch({ sessionId: null, status: 'uncertain' })]) {
    for (const creator of ['other', 'worker-2', null]) {
      const alone = await board({ runs: [forged], ...inB, creators: { 2: creator } }, undefined, [record])
      assert.deepEqual([alone.board.runs.map((one) => one.id), alone.text.includes('SECRET')], [[LAUNCH], false])
      assert.ok(!alone.calls.some((call) => /task-list|inbox/.test(call)), 'its content is not even read')
    }
  }
  const real = await board({ runs: [run(1, `Real ${runTag(LAUNCH)}`), forged], workers: [worker(1), ...inB.workers],
    tasks: { 1: [task(1)], ...inB.tasks }, questions: inB.questions, creators: { 2: 'other' } }, undefined, [launch()])
  assert.deepEqual([real.board.runs.map((one) => [one.id, one.link]), real.text.includes('SECRET')], [[[`run_${hex(1)}`, 'launched']], false])
})

test('3: without workers nothing proves a tag, so only the launch itself shows', async () => {
  const { board: view, text } = await board({ runs: [run(2, `SECRET-B goal ${runTag(LAUNCH)}`)] }, undefined, [launch()])
  assert.deepEqual([view.runs.map((one) => [one.id, one.objective]), text.includes('SECRET')], [[[LAUNCH, '']], false])
})

test('3: a Run here with a foreign coordinator is no launch, and the own one may work anywhere', async () => {
  const copied = await board({ runs: tagged, workers: [worker(1)], tasks: { 1: [task(1)] }, creators: { 1: 'other' } }, undefined, [launch()])
  assert.deepEqual(copied.board.runs.map((one) => [one.link, one.launchId]), [['launched', LAUNCH], ['workers', null]])
  const far = await board({ runs: tagged, workers: [worker(1, { at: AWAY })], tasks: { 1: [task(1)] } }, undefined, [launch()])
  assert.deepEqual([far.run.link, far.run.members.length], ['launched', 1])
})

test('3: a helper that a worker started does not hide the coordinator', async () => {
  const { run: team } = await board({ runs: tagged, workers: [worker(1), worker(2)], tasks: { 1: [task(1), task(2)] },
    creators: { 2: 'session-1' } }, undefined, [launch()])
  assert.deepEqual([team.link, team.coordinator?.state, team.members.length], ['launched', 'working', 2])
})

test('3: a retried Run with the same tag replaces the first', async () => {
  const twice = await board({ runs: [...tagged, run(2, `Again ${runTag(LAUNCH)}`)], workers: [worker(1), worker(2, { run: 2 })],
    tasks: { 1: [task(1)], 2: [task(2)] } }, undefined, [launch()])
  assert.deepEqual(twice.board.runs.map((one) => [one.objective, one.launchId]), [['Again', LAUNCH], ['Build it', null]])
})

test('4: questions, reports and failures follow one rule for whose turn it is', async () => {
  const live = { workers: [worker(1)], tasks: { 1: [task(1)] } }
  const ask = (minutes: number) => ({ ...live, questions: { 1: [{ ...question(1, 1), created_at: at(minutes) }] } })
  const fail = (minutes: number) => ({ workers: [worker(1, { state: 'failed', dispatch: 'failed' })], tasks: { 1: [task(1, 'failed', { done: sql(minutes) })] } })
  const events: [string, (minutes: number) => Partial<World>][] = [['answer-question', ask], ['review-report', (minutes) => reported(minutes)], ['reconcile', fail]]
  for (const [code, event] of events) {
    const turn = async (minutes: number, chat: ReturnType<typeof agent>) => (await board({ runs: tagged, ...event(minutes), agents: [chat] }, implemented, [both])).next
    assert.deepEqual(await turn(-1, lead('done', -20)), [code, 'coordinator', KEY], `${code}: being woken`)
    assert.deepEqual(await turn(-1, lead('working', 0)), [code, 'coordinator', KEY], `${code}: at work`)
    assert.deepEqual(await turn(-10, lead('done', -20)), [code, 'you', KEY], `${code}: nobody woke it`)
  }
  const after = async (event: Partial<World>) => (await board({ runs: tagged, ...event, agents: [lead('done', -2)] }, implemented, [both])).next
  assert.deepEqual(await after(ask(-5)), ['answer-question', 'you', KEY])
  assert.deepEqual(await after(fail(-5)), ['reconcile', 'you', KEY])
})

test('4: a report whose coordinator had its turn waits for the others, or for the owner', async () => {
  const claimed = core({ tasks: [row('TASK-102', 'working')] })
  const alone = await board({ ...reported(-10), agents: [lead('done', -2)] }, claimed, [both])
  assert.deepEqual([alone.run.state, alone.next], ['stalled', ['reconcile', 'you', LAUNCH]])
  const one = reported(-10)
  const others = await board({ ...one, workers: [...one.workers, worker(2)], tasks: { 1: [...one.tasks[1], task(2)] }, agents: [lead('done', -2)] }, claimed, [both])
  assert.deepEqual(others.next, ['wait-for-team', 'member', `ctx_${hex(2)}`])
})

test('4: a coordinator at a prompt comes before the question it cannot answer', async () => {
  for (const launches of [[launch()], []]) {
    const { next, run: team } = await board({ runs: tagged, workers: [worker(1)], tasks: { 1: [task(1)] }, questions: { 1: [question(1, 1)] },
      agents: [lead('waiting', -1)] }, undefined, launches)
    assert.deepEqual(next, ['answer-question', 'you', team.coordinator!.key])
  }
})

test('9: a team that stopped before its first worker can be dismissed', async () => {
  const { run: team, next } = await board({ runs: tagged, agents: [lead('done', -2)] }, core({ tasks: [row('TASK-101', 'ready')] }), [launch()])
  assert.deepEqual([team.id, team.state, team.dismissable, next], [LAUNCH, 'stalled', true, ['reconcile', 'you', LAUNCH]])
  const alone = await board({ runs: tagged, agents: [lead('done', -2)] }, core({ verified: ['TASK-1'] }), [launch()])
  assert.equal(alone.run.state, 'settled', 'its coordinator did the work itself')
  assert.equal((await board({ runs: tagged, agents: [] }, undefined, [launch()])).run.state, 'settled')
})

test('10: only a tag at the very end of its line names the seat', async () => {
  const seat = async (title: string, line?: string) => {
    const { run: team } = await board({ workers: [worker(1)], tasks: { 1: [task(1, 'dispatched', { title, line })] } },
      core({ tasks: [row('TASK-101', 'working'), row('GATE-290', 'locked')] }))
    return [team.members[0].seat, team.members[0].nodeId, team.members[0].task]
  }
  const quoted = seatTag('integration', 'GATE-290'), own = seatTag('builder', 'TASK-101')
  assert.deepEqual(await seat(`Fix ${quoted} parser ${own}`), ['builder', 'TASK-101', 'Fix parser'])
  assert.deepEqual(await seat(`Fix ${quoted} parser`), [null, null, 'Fix parser'])
  assert.deepEqual(await seat(`Fix ${quoted} parser`, `Fix the parser ${own} `), ['builder', 'TASK-101', 'Fix parser'])
})

test('8: folders with spaces and other roots do not reach the panel', () => {
  const folders = { workspace: '/Users/mary ann/My Docs/shop (new)', home: '/Users/mary ann' }
  const shown = (text: string) => clean(text, 400, folders)
  assert.equal(shown('see /Users/mary ann/My Docs/shop (new)/src/a.ts now'), 'see …/src/a.ts now')
  assert.equal(shown('in /Users/mary\\ ann/My\\ Docs/shop\\ (new) and file:///Users/mary%20ann/x/y.md'), 'in … and …/y.md')
  assert.equal(shown('at /Users/mary ann/notes/plan.md, not /Users/mary annex'), 'at …/plan.md, not … annex')
  for (const path of ['/srv/app/secret/x', '/data/secret/x', '/usr/local/secret/x', '/nix/store/secret/x', '/media/secret/x', '~bob/secret/x']) assert.equal(shown(path), '…/x')
  assert.equal(shown('a guard-task-26cb99ebf2b49eddbff5a3f527ba14b5'), 'a …')
  assert.equal(shown('GET /api/v1/orders and and/or'), 'GET /api/v1/orders and and/or')
})

test('8: the board cleans with this workspace, its children and the home folder', async () => {
  const child = 'repo::/work sites/child one'
  const { text } = await board({ places: [place(HERE), place(CHILD, HERE), place(child, HERE)], workers: [worker(1)],
    tasks: { 1: [task(1, 'dispatched', { title: `Edit /work sites/child one/a.ts and ${homedir()}/private notes` })] } },
    core({ title: 'Plan in /Users/someone/here', goal: `${homedir()}/deep/goal.md`, tasks: [row('TASK-1', 'ready', { title: '/srv/shop/secret.csv' })] }))
  assert.doesNotMatch(text, /work sites|\/Users\/|\/srv\/|deep/)
})

// From the second check.
test('a team that was not started here ends with its coordinator chat', async () => {
  const now = { runs: [run(1)], workers: [worker(1)], tasks: { 1: [task(1)] } }
  const open = await board({ ...now, agents: [agent('boss', 'done'), agent('session-1', 'done')] })
  assert.deepEqual([open.run.link, open.run.state, open.run.dismissable], ['workers', 'stalled', false])
  const closed = await board({ ...now, agents: [agent('session-1', 'done')] })
  assert.deepEqual([closed.run.state, closed.next[0]], ['settled', 'no-plan'])
  assert.deepEqual([maybeOpen(closed.board), maybeOpen(open.board)], [true, false], 'asleep and closed look the same, so a start names it')
  const working = await board({ ...now, agents: [agent('session-1')] })
  assert.equal(working.run.state, 'active', 'a member that works keeps it alive')
  const lost = { ...now, workers: [worker(1, { state: 'stopped' })], agents: [] }
  assert.deepEqual([(await board(lost)).run.state, (await board(lost)).next[0]], ['settled', 'no-plan'], 'nothing is left to ask for')
})
