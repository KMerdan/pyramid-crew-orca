import { createHash } from 'node:crypto'
import { offered } from '../facts.ts'
import type { CoreFacts, CoreReading, LocalWorkspace } from '../facts.ts'
import type { Proposal, ProposalKind, Refusal, RefusalCode, Seat, SeatName, Stage, Warning } from '../protocol.ts'
import { writePrompt } from './prompt.ts'

export const refuse = (code: RefusalCode, nodes: string[] = []): Refusal => ({ status: 'refused', code, nodes })

/** What a seat can work on. An outcome or the intent is one too, and is no task. */
export interface Target { id: string; title: string; kind: string; stage: Stage | null }

/** Project text without paths, guards and tags, as the board shows it. */
export type Clean = (text: string, max: number) => string

/** IDs stand in commands and tags of the brief. */
const plainId = /^[A-Z][A-Z0-9-]{0,79}$/

/** One proposal from one reading. Pure, so a launch can recompute it and compare the ID. */
export function buildProposal(
  workspace: LocalWorkspace, reading: CoreReading, teamRunning: boolean, slots: number, pluginDir: string, clean: Clean,
): Proposal | Refusal {
  if (!Number.isInteger(slots) || slots < 2 || slots > 4) return refuse('invalid')
  if (!workspace.isLocal) return refuse('remote-workspace')
  if (reading.state === 'none') return refuse('no-plan')
  if (reading.state === 'unreadable') return refuse('core-unreadable')
  const { facts } = reading
  if (facts.lifecycle !== 'active') return refuse('intent-inactive')
  if (teamRunning) return refuse('team-running')
  const { step, ids } = offered(facts)
  if (step === 'held') return refuse('work-in-progress', ids)
  if (step === 'none') return refuse('nothing-ready')

  const known = new Map<string, Target>(facts.tasks.map(({ id, title, kind, stage }) => [id, { id, title: clean(title, 200), kind, stage }]))
  for (const { id, title, kind } of step === 'check' ? facts.checkable : []) known.set(id, { id, title: clean(title, 200), kind, stage: 'check' })
  const nodes = ids.flatMap(id => known.get(id) ?? [])
  const group = step === 'build' && ids.length > 1 ? facts.groups[0] : undefined
  const gate = group?.joinGate ? known.get(group.joinGate) : undefined
  // Core was asked for at most this many seats. Anything else is not its answer to this question.
  if (nodes.length !== ids.length || nodes.length > slots || (group?.joinGate && !gate)
    || ![...nodes, ...(gate ? [gate] : [])].every(node => plainId.test(node.id))) return refuse('core-unreadable')

  const kind = step === 'check' ? 'verify' : kindOf(nodes)
  const seats = staff(kind, nodes, slots, facts)
  const later = seats.filter(seat => seat.starts === 'after-build').length
  const warnings: Warning[] = []
  if (seats.some(seat => seat.model === null)) warnings.push('models-unknown')
  if (step === 'build' && !group) warnings.push('serial-only')
  if (group?.isolation === 'separate-worktrees') warnings.push('needs-isolation')
  // The coordinator stays seated while the later seats are filled.
  if (Math.max(seats.length - later, 1 + later) < slots) warnings.push('fewer-seats-than-asked')

  const plan = {
    kind,
    nodes: nodes.map(({ id, title, kind }) => ({ id, title, kind })),
    joinGate: gate ? { id: gate.id, title: gate.title } : null,
    slots, seats, host: facts.models?.host ?? null, warnings,
  }
  const prompt = writePrompt(plan, facts, { kit: pluginDir, root: workspace.path, runtime: facts.runtime }, clean)
  return { status: 'proposal', id: proposalId(workspace, facts, plan, prompt), ...plan, prompt }
}

function kindOf(nodes: Target[]): ProposalKind {
  // Specialist teams work on one obstacle. Core's groups are always staffed one seat per task.
  if (nodes.length > 1) return 'build'
  return nodes[0].kind === 'research' ? 'investigate' : nodes[0].kind === 'contract' ? 'plan' : 'build'
}

function staff(kind: ProposalKind, nodes: Target[], slots: number, facts: CoreFacts): Seat[] {
  const seat = (name: SeatName, stage: Stage | null, nodeId: string | null, starts: Seat['starts'] = 'now'): Seat =>
    ({ seat: name, stage, nodeId, model: (stage && facts.models?.roles[stage]) || null, starts })
  const [own, ...rest] = nodes
  const shared = rest.length ? null : own.id
  const second = slots > 2 ? 'now' : 'after-build'   // with two seats it reuses the first helper's seat
  switch (kind) {
    case 'verify': return [
      seat('coordinator', 'check', own.id),
      seat('behavior', 'check', own.id), seat('integration', 'check', own.id, second),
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
