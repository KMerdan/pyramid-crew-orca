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
  createdAt: 1, dismissable: false, questionsRead: true, stalled: false, prompts: [], broken: [], reported: [], places: new Map(), ...change,
})
const asked = { id: 'q', from: 'w', text: '?', askedAt: null }
const plan = core({
  tasks: [row('A', 'awaiting-check', { claimed: false }), row('P', 'paused'), row('B', 'blocked'), row('R', 'ready')],
  checkable: ['A'], blockers: ['B'], groups: [{ ids: ['R', 'S'], joinGate: null, isolation: 'shared-read-only' }], closureReady: true,
})
const facts = (change: object) => core({ ...(plan.state === 'ready' ? plan.facts : {}), ...change })

// Each row holds everything the rows below it react to, so the order itself is under test.
const all = team({ state: 'active', questions: [asked], broken: ['f'], reported: ['r'],
  members: [person('f', 'failed', 'F'), person('r', 'reported', 'P'), person('w', 'working', 'W')] })
const ladder: [string, Situation, [string, string, string | null, string[]]][] = [
  ['question', { core: plan, orcaRead: true, teams: [all] }, ['answer-question', 'coordinator', 'w', []]],
  ['failed', { core: plan, orcaRead: true, teams: [{ ...all, questions: [] }] }, ['reconcile', 'coordinator', 'f', ['F']]],
  ['report', { core: plan, orcaRead: true, teams: [{ ...all, questions: [], broken: [] }] }, ['review-report', 'coordinator', 'r', ['P']]],
  ['team', { core: plan, orcaRead: true, teams: [{ ...all, questions: [], broken: [], reported: [] }] }, ['wait-for-team', 'member', 'w', ['W']]],
  ['plan', { core: { state: 'none' }, orcaRead: true, teams: [] }, ['no-plan', 'you', null, []]],
  ['check', { core: plan, orcaRead: true, teams: [team()] }, ['run-check', 'you', null, ['A']]],
  ['claimed', { core: facts({ checkable: [] }), orcaRead: true, teams: [] }, ['reconcile', 'you', null, ['P']]],
  ['blocker', { core: facts({ checkable: [], tasks: [] }), orcaRead: true, teams: [] }, ['resolve-blocker', 'you', null, ['B']]],
  ['ready', { core: facts({ checkable: [], tasks: [], blockers: [] }), orcaRead: true, teams: [] }, ['start-team', 'you', null, ['R', 'S']]],
  ['close', { core: facts({ checkable: [], tasks: [], blockers: [], groups: [] }), orcaRead: true, teams: [] }, ['confirm-close', 'you', null, []]],
  ['complete', { core: facts({ lifecycle: 'completed' }), orcaRead: true, teams: [] }, ['complete', 'none', null, []]],
]

test('the table has one tested row each, in this order', () => {
  assert.deepEqual(NEXT.map(([name]) => name), ladder.map(([name]) => name))
})
for (const [name, now, expected] of ladder) {
  test(`next: ${name}`, () => {
    const { code, owner, member, nodes } = nextStep(now)
    assert.deepEqual([code, owner, member, nodes], expected)
    const rule = NEXT.find(([one]) => one === name)![1]
    assert.notEqual(rule(now), null, 'this row answers, not a later one')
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
  assert.equal(code({ orcaRead: false, teams: [team({ questions: [asked] })] }), 'answer-question')
})

test('a team in which nobody works is not called working', () => {
  const step = (...teams: Team[]) => { const { code, owner, member, nodes } = nextStep({ core: plan, orcaRead: true, teams }); return [code, owner, member, nodes] }
  const still = team({ state: 'active', stalled: true, coordinator: person('boss', 'idle') })
  assert.deepEqual(step(still), ['reconcile', 'you', 'boss', []])
  assert.deepEqual(step({ ...still, members: [person('w', 'idle', 'W')] }), ['reconcile', 'you', 'w', ['W']])
  assert.deepEqual(step(still, team({ state: 'active', members: [person('x', 'working')] })), ['wait-for-team', 'member', 'x', []])
})

test('without its coordinator the owner has to act', () => {
  const orphan = team({ coordinator: person('boss', 'lost'), reported: ['r'], members: [person('r', 'reported')] })
  assert.equal(nextStep({ core: plan, orcaRead: true, teams: [orphan] }).owner, 'you')
  assert.equal(nextStep({ core: plan, orcaRead: true, teams: [{ ...orphan, questions: [asked] }] }).owner, 'you')
})

test('serial work starts with one task', () => {
  const now = { core: core({ serial: ['X', 'Y'] }), orcaRead: true, teams: [] }
  assert.deepEqual(nextStep(now).nodes, ['X'])
})
