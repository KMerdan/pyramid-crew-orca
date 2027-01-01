// The one next step. The order of this table is the order of importance.
import type { NextStep } from '../protocol.ts'
import type { BoardReading } from './core.ts'
import type { Team } from './board.ts'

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
const coordinated = (team: Team) => !!team.coordinator && !['lost', 'unknown'].includes(team.coordinator.state)

function member(team: Team | undefined, key: string | undefined, code: NextStep['code']): Answer {
  const found = team?.members.find((one) => one.key === key)
  return found ? say(code, coordinated(team!) ? 'coordinator' : 'you', found.nodeId ? [found.nodeId] : [], found.key) : null
}

export const NEXT: [name: string, rule: (now: Situation) => Answer][] = [
  ['question', ({ teams, orcaRead }) => {
    for (const team of teams) {
      const question = team.questions[0]
      if (question) return say('answer-question', coordinated(team) ? 'coordinator' : 'you', [], question.from)
    }
    for (const team of teams) {
      // Waiting at a prompt: only a person can answer that.
      const waiting = [team.coordinator, ...team.members].find((one) => one && team.prompts.includes(one.key))
      if (waiting) return say('answer-question', 'you', waiting.nodeId ? [waiting.nodeId] : [], waiting.key)
    }
    return orcaRead && teams.every((team) => team.questionsRead) ? null : 'unknown'
  }],
  ['failed', ({ teams }) => {
    const team = teams.find((one) => one.broken.length)
    return member(team, team?.broken[0], 'reconcile')
  }],
  ['report', ({ teams }) => {
    const team = teams.find((one) => one.reported.length)
    return member(team, team?.reported[0], 'review-report')
  }],
  ['team', ({ teams }) => {
    const team = teams.find((one) => !one.stalled && ['starting', 'active', 'waiting'].includes(one.state))
    if (!team) {
      // Nobody works and nobody asks, so nothing happens until the owner looks.
      const stalled = teams.find((one) => one.stalled)
      const idle = stalled && (stalled.members.find((one) => one.state === 'idle') ?? stalled.coordinator)
      if (stalled) return say('reconcile', 'you', idle?.nodeId ? [idle.nodeId] : [], idle?.key ?? null)
      return teams.some((one) => one.state === 'unknown') ? 'unknown' : null
    }
    const busy = team.members.find((one) => one.state === 'working' || one.state === 'starting')
    return say('wait-for-team', busy ? 'member' : 'coordinator', busy?.nodeId ? [busy.nodeId] : [], busy?.key ?? team.coordinator?.key ?? null)
  }],
  ['plan', ({ core }) => core.state === 'none' ? say('no-plan', 'you') : core.state === 'unreadable' ? 'unknown' : null],
  ['check', (now) => {
    const nodes = facts(now)?.checkable ?? []
    return nodes.length ? say('run-check', 'you', nodes) : null
  }],
  ['claimed', (now) => {
    const held = facts(now)?.tasks.filter((task) => task.claimed || task.state === 'working' || task.state === 'paused') ?? []
    return held.length ? say('reconcile', 'you', held.map((task) => task.id)) : null
  }],
  ['blocker', (now) => {
    const nodes = facts(now)?.blockers ?? []
    return nodes.length ? say('resolve-blocker', 'you', nodes) : null
  }],
  ['ready', (now) => {
    const plan = facts(now)
    const nodes = plan?.groups[0]?.ids ?? plan?.serial.slice(0, 1) ?? []
    return nodes.length ? say('start-team', 'you', nodes) : null
  }],
  ['close', (now) => facts(now)?.closureReady ? say('confirm-close', 'you') : null],
  ['complete', ({ core }) => core.state === 'ready' && core.facts.lifecycle !== 'active' ? say('complete', 'none') : null],
]

export function nextStep(now: Situation): NextStep {
  for (const [, rule] of NEXT) {
    const answer = rule(now)
    if (answer === 'unknown') break
    if (answer) return answer
  }
  return say('unknown', 'none')
}
