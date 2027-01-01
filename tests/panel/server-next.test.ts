import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Member } from '../../panel/protocol.ts'
import type { Team } from '../../panel/server/board.ts'
import { NEXT, nextStep, type Situation } from '../../panel/server/next.ts'
import { core, row } from './server-fixture.ts'

const person = (key: string, state: Member['state'], nodeId: string | null = null): Member =>
  ({ key, name: key, seat: null, task: null, nodeId, state, agent: null, model: null, since: null, opens: 'workspace', chat: null })
const team = (change: Partial<Team> = {}): Team => ({
  id: 'run', objective: '', link: 'launched', state: 'settled', coordinator: person('boss', 'working'), members: [], questions: [],
  createdAt: 1, launchId: null, dismissable: false, questionsRead: true, prompts: [], asked: [], broken: [], reported: [], places: new Map(), ...change,
})
const plan = core({
  tasks: [row('A', 'awaiting-check'), row('P', 'paused'), row('B', 'blocked'), row('R', 'ready')],
  checkable: [{ id: 'A', title: 'A', kind: 'implementation' }, { id: 'O', title: 'O', kind: 'outcome' }],
  blockers: ['B'], groups: [{ ids: ['R', 'S'], joinGate: null, isolation: 'shared-read-only' }], serial: ['X'], closureReady: true,
})
const facts = (change: object) => core({ ...(plan.state === 'ready' ? plan.facts : {}), ...change })

// Each row holds everything the rows below it react to, so the order itself is under test.
const all = team({ state: 'active', prompts: ['p'], asked: [{ key: 'w', owner: 'coordinator' }], broken: [{ key: 'f', owner: 'coordinator' }],
  reported: [{ key: 'r', owner: 'you' }], members: [person('f', 'failed', 'F'), person('r', 'reported', 'P'), person('w', 'working', 'W')] })
const only = (change: Partial<Team>) => ({ core: plan, orcaRead: true, teams: [{ ...all, ...change }] })
const ladder: [string, Situation, [string, string, string | null, string[]]][] = [
  ['question', only({}), ['answer-question', 'you', 'p', []]],
  ['question', only({ prompts: [] }), ['answer-question', 'coordinator', 'w', ['W']]],
  ['failed', only({ prompts: [], asked: [] }), ['reconcile', 'coordinator', 'f', ['F']]],
  ['report', only({ prompts: [], asked: [], broken: [] }), ['review-report', 'you', 'r', ['P']]],
  ['team', only({ prompts: [], asked: [], broken: [], reported: [] }), ['wait-for-team', 'member', 'w', ['W']]],
  ['plan', { core: { state: 'none' }, orcaRead: true, teams: [team()] }, ['no-plan', 'you', null, []]],
  ['held', { core: plan, orcaRead: true, teams: [] }, ['reconcile', 'you', null, ['P']]],
  ['check', { core: facts({ tasks: [] }), orcaRead: true, teams: [] }, ['run-check', 'you', null, ['A']]],
  ['blocker', { core: facts({ tasks: [], checkable: [] }), orcaRead: true, teams: [] }, ['resolve-blocker', 'you', null, ['B']]],
  ['build', { core: facts({ tasks: [], checkable: [], blockers: [] }), orcaRead: true, teams: [] }, ['start-team', 'you', null, ['R', 'S']]],
  ['close', { core: facts({ tasks: [], checkable: [], blockers: [], groups: [], serial: [] }), orcaRead: true, teams: [] }, ['confirm-close', 'you', null, []]],
  ['complete', { core: facts({ lifecycle: 'completed' }), orcaRead: true, teams: [] }, ['complete', 'none', null, []]],
  ['complete', { core: facts({ lifecycle: 'archived' }), orcaRead: true, teams: [] }, ['plan-ended', 'none', null, []]],
]
const answer = (now: Situation) => { const { code, owner, member, nodes } = nextStep(now); return [code, owner, member, nodes] }

test('the table has tested rows for each rule, in this order', () => {
  assert.deepEqual(NEXT.map(([name]) => name), [...new Set(ladder.map(([name]) => name))])
})
for (const [name, now, expected] of ladder) {
  test(`next: ${name} ${expected[0]} ${expected[1]}`, () => {
    assert.deepEqual(answer(now), expected)
    assert.notEqual(NEXT.find(([one]) => one === name)![1](now), null, 'this row answers, not a later one')
  })
}

test('what could not be read stops the table instead of falling through', () => {
  const code = (now: Partial<Situation>) => nextStep({ core: plan, orcaRead: true, teams: [], ...now }).code
  assert.equal(code({ orcaRead: false }), 'unknown')
  assert.equal(code({ teams: [team({ questionsRead: false })] }), 'unknown')
  assert.equal(code({ teams: [team({ state: 'unknown' })] }), 'unknown')
  assert.equal(code({ core: { state: 'unreadable', problem: 'core-changed' } }), 'unknown')
  assert.equal(code({ core: core() }), 'unknown')
  // A known question is still worth saying while another part is unreadable.
  assert.equal(code({ orcaRead: false, teams: [team({ asked: [{ key: null, owner: 'you' }] })] }), 'answer-question')
})

test('a team in which nobody works is not called working', () => {
  const step = (...teams: Team[]) => answer({ core: plan, orcaRead: true, teams })
  const still = team({ state: 'stalled', coordinator: person('boss', 'idle') })
  assert.deepEqual(step(still), ['reconcile', 'you', 'boss', []])
  assert.deepEqual(step({ ...still, members: [person('w', 'idle', 'W')] }), ['reconcile', 'you', 'w', ['W']])
  assert.deepEqual(step(still, team({ state: 'active', members: [person('x', 'working')] })), ['wait-for-team', 'member', 'x', []])
})

test('the sentence and the proposal ask the same question', () => {
  const one = { id: 'TASK-101', title: '', kind: 'implementation' }
  const step = (change: object) => answer({ core: core({ serial: ['TASK-102'], ...change }), orcaRead: true, teams: [] })
  assert.deepEqual(step({ checkable: [one] }), ['run-check', 'you', null, ['TASK-101']])
  const held = { onHold: ['GATE-290'], blockers: ['GATE-290'], checkable: [] }
  assert.deepEqual(step({ ...held, tasks: [row('TASK-102', 'needs-rework')], serial: ['TASK-102'] }), ['start-team', 'you', null, ['TASK-102']])
  assert.deepEqual(step({ ...held, tasks: [row('TASK-102', 'ready')], serial: ['TASK-102'] }), ['resolve-blocker', 'you', null, ['GATE-290']])
  assert.deepEqual(step({ checkable: [one], tasks: [row('TASK-102', 'working')] }), ['reconcile', 'you', null, ['TASK-102']])
  assert.deepEqual(step({ serial: [], checkable: [{ id: 'INTENT-1', title: '', kind: 'intent' }] }), ['run-check', 'you', null, ['INTENT-1']])
})
