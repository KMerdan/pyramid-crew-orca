import { createHash } from 'node:crypto'
import type { CoreFacts, CoreReading, LocalWorkspace } from '../facts.ts'
import type { Proposal, ProposalKind, Refusal, RefusalCode, Seat, SeatName, Stage, TaskRow, Warning } from '../protocol.ts'
import { writePrompt } from './prompt.ts'

export const refuse = (code: RefusalCode, nodes: string[] = []): Refusal => ({ status: 'refused', code, nodes })

/** One proposal from one reading. Pure, so a launch can recompute it and compare the ID. */
export function buildProposal(
  workspace: LocalWorkspace, reading: CoreReading, teamRunning: boolean, slots: number, skillDir: string,
): Proposal | Refusal {
  if (!Number.isInteger(slots) || slots < 2 || slots > 4) return refuse('invalid')
  if (!workspace.isLocal) return refuse('remote-workspace')
  if (reading.state === 'none') return refuse('no-plan')
  if (reading.state === 'unreadable') return refuse('core-unreadable')
  const { facts } = reading
  if (facts.lifecycle !== 'active') return refuse('intent-inactive')
  if (teamRunning) return refuse('team-running')
  const held = facts.tasks.filter(task => task.claimed || task.state === 'working' || task.state === 'paused')
  if (held.length) return refuse('work-in-progress', held.map(task => task.id))

  const group = facts.groups[0]
  const ids = group?.ids ?? firstSerial(facts)
  if (!ids.length) return refuse('nothing-ready')
  const byId = new Map(facts.tasks.map(task => [task.id, task]))
  const nodes = ids.flatMap(id => byId.get(id) ?? [])
  const gate = group?.joinGate ? byId.get(group.joinGate) : undefined
  // Core was asked for at most this many seats. Anything else is not its answer to this question.
  if (nodes.length !== ids.length || nodes.length > slots || (group?.joinGate && !gate)) return refuse('core-unreadable')

  const kind = kindOf(nodes)
  const seats = staff(kind, nodes, slots, facts)
  const later = seats.filter(seat => seat.starts === 'after-build').length
  const warnings: Warning[] = []
  if (seats.some(seat => seat.model === null)) warnings.push('models-unknown')
  if (!group) warnings.push('serial-only')
  if (group?.isolation === 'separate-worktrees') warnings.push('needs-isolation')
  // The coordinator stays seated while the later seats are filled.
  if (Math.max(seats.length - later, 1 + later) < slots) warnings.push('fewer-seats-than-asked')

  const plan = {
    kind,
    nodes: nodes.map(({ id, title, kind }) => ({ id, title, kind })),
    joinGate: gate ? { id: gate.id, title: gate.title } : null,
    slots, seats, host: facts.models?.host ?? null, warnings,
  }
  const prompt = writePrompt(plan, nodes, facts, skillDir)
  return { status: 'proposal', id: proposalId(workspace, facts, plan, prompt), ...plan, prompt }
}

/** Core's first serial task, else the first implemented or open check that can run now. */
function firstSerial(facts: CoreFacts): string[] {
  if (facts.serial.length) return facts.serial.slice(0, 1)
  const checkable = new Set(facts.tasks
    .filter(task => task.state === 'awaiting-check' || (task.gate && (task.state === 'ready' || task.state === 'needs-rework')))
    .map(task => task.id))
  return [...facts.pendingAudits, ...checkable].filter(id => checkable.has(id)).slice(0, 1)
}

function kindOf(nodes: TaskRow[]): ProposalKind {
  if (nodes.every(task => task.gate || task.state === 'awaiting-check')) return 'verify'
  // Specialist teams work on one obstacle. Core's groups are always staffed one seat per task.
  if (nodes.length > 1) return 'build'
  return nodes[0].kind === 'research' ? 'investigate' : nodes[0].kind === 'contract' ? 'plan' : 'build'
}

function staff(kind: ProposalKind, nodes: TaskRow[], slots: number, facts: CoreFacts): Seat[] {
  const seat = (name: SeatName, stage: Stage | null, nodeId: string | null, starts: Seat['starts'] = 'now'): Seat =>
    ({ seat: name, stage, nodeId, model: (stage && facts.models?.roles[stage]) || null, starts })
  const [own, ...rest] = nodes
  const shared = rest.length ? null : own.id
  const second = slots > 2 ? 'now' : 'after-build'   // with two seats it reuses the first helper's seat
  switch (kind) {
    case 'verify': return [
      seat('coordinator', 'check', own.id),
      seat('behavior', 'check', shared), seat('integration', 'check', shared, second),
    ]
    case 'investigate': return [
      seat('coordinator', own.stage, own.id),
      seat('reproducer', own.stage, own.id), seat('tracer', own.stage, own.id, 'after-build'),
    ]
    case 'plan': return [
      seat('coordinator', own.stage, own.id),
      seat('architect', 'plan', own.id), seat('verifier', 'check', own.id, second),
    ]
    case 'build': {
      // One freed seat can hold one check. For a group the risk is where the parts meet.
      const checks: SeatName[] = !rest.length ? ['behavior'] : slots > 2 ? ['behavior', 'integration'] : ['integration']
      return [
        seat('coordinator', own.stage, own.id),
        ...rest.map(task => seat('builder', task.stage, task.id)),
        ...checks.map(name => seat(name, 'check', shared, 'after-build')),
      ]
    }
  }
}

/** Arrays fix the order, so the same facts always give the same bytes. */
function proposalId(workspace: LocalWorkspace, { context }: CoreFacts, plan: Omit<Proposal, 'status' | 'id' | 'prompt'>, prompt: string) {
  const canonical = JSON.stringify([
    'crew-proposal-v1', workspace.id,
    [context.id, context.planId, context.planRevision, context.graphVersion],
    plan.kind, plan.nodes.map(node => [node.id, node.title, node.kind]),
    plan.joinGate && [plan.joinGate.id, plan.joinGate.title], plan.slots,
    plan.seats.map(seat => [seat.seat, seat.stage, seat.nodeId, seat.model, seat.starts]),
    plan.warnings, prompt,
  ])
  return createHash('sha256').update(canonical).digest('hex')
}
