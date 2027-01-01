// The one next step. The order of this table is the order of importance.
import { offered } from '../facts.ts'
import type { NextStep } from '../protocol.ts'
import type { BoardReading } from './core.ts'
import type { Open, Team } from './board.ts'

export interface Situation {
  core: BoardReading
  teams: Team[]
  /** False when Orca's Runs or workers could not be read at all. */
  orcaRead: boolean
}

/** null: this row does not apply. 'unknown': it cannot be told, so no later row may speak. */
type Answer = NextStep | 'unknown' | null

const say = (code: NextStep['code'], owner: NextStep['owner'], nodes: string[] = [], member: string | null = null): NextStep =>
  ({ code, owner, member, nodes })

const facts = ({ core }: Situation) => core.state === 'ready' && core.facts.lifecycle === 'active' ? core.facts : null
const offer = (now: Situation, step: ReturnType<typeof offered>['step']) => {
  const plan = facts(now)
  const next = plan && offered(plan)
  return next?.step === step ? next.ids : null
}

function first(teams: Team[], pick: (team: Team) => Open[], code: NextStep['code']): Answer {
  const team = teams.find((one) => pick(one).length)
  if (!team) return null
  const [{ key, owner }] = pick(team)
  const node = team.members.find((one) => one.key === key)?.nodeId
  return say(code, owner, node ? [node] : [], key)
}

export const NEXT: [name: string, rule: (now: Situation) => Answer][] = [
  // Only a person can clear a prompt, and a coordinator that waits at one answers nobody.
  ['question', ({ teams, orcaRead }) => first(teams, (team) => team.prompts.map((key) => ({ key, owner: 'you' })), 'answer-question')
    ?? first(teams, (team) => team.asked, 'answer-question')
    ?? (orcaRead && teams.every((team) => team.questionsRead) ? null : 'unknown')],
  ['failed', ({ teams }) => first(teams, (team) => team.broken, 'reconcile')],
  ['report', ({ teams }) => first(teams, (team) => team.reported, 'review-report')],
  ['team', ({ teams }) => {
    const team = teams.find((one) => ['starting', 'active', 'waiting'].includes(one.state))
    if (!team) {
      // Nobody works and nobody asks, so nothing happens until the owner looks.
      const stalled = teams.find((one) => one.state === 'stalled')
      const idle = stalled && (stalled.members.find((one) => one.state === 'idle') ?? stalled.coordinator)
      if (stalled) return say('reconcile', 'you', idle?.nodeId ? [idle.nodeId] : [], idle?.key ?? null)
      return teams.some((one) => one.state === 'unknown') ? 'unknown' : null
    }
    const busy = team.members.find((one) => one.state === 'working' || one.state === 'starting')
    return say('wait-for-team', busy ? 'member' : 'coordinator', busy?.nodeId ? [busy.nodeId] : [], busy?.key ?? team.coordinator?.key ?? null)
  }],
  ['plan', ({ core }) => core.state === 'none' ? say('no-plan', 'you') : core.state === 'unreadable' ? 'unknown' : null],
  ['held', (now) => {
    const nodes = offer(now, 'held')
    return nodes && say('reconcile', 'you', nodes)
  }],
  ['check', (now) => {
    const nodes = offer(now, 'check')
    return nodes && say('run-check', 'you', nodes)
  }],
  ['blocker', (now) => {
    // With work on hold only a repair is offered, and that may be what the hold waits for.
    if (facts(now)?.onHold.length && offer(now, 'build')) return null
    const nodes = facts(now)?.blockers ?? []
    return nodes.length ? say('resolve-blocker', 'you', nodes) : null
  }],
  ['build', (now) => {
    const nodes = offer(now, 'build')
    return nodes && say('start-team', 'you', nodes)
  }],
  ['close', (now) => facts(now)?.closureReady ? say('confirm-close', 'you') : null],
  ['complete', ({ core }) => core.state !== 'ready' || core.facts.lifecycle === 'active' ? null
    : say(core.facts.lifecycle === 'completed' ? 'complete' : 'plan-ended', 'none')],
]

export function nextStep(now: Situation): NextStep {
  for (const [, rule] of NEXT) {
    const answer = rule(now)
    if (answer === 'unknown') break
    if (answer) return answer
  }
  return say('unknown', 'none')
}
