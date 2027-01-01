import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { OrcaCliError } from '../facts.ts'
import type { LaunchRecord, LocalWorkspace, StarterDeps } from '../facts.ts'
import type { AgentChoice, CrewRequests, LaunchReply, Proposal, Refusal, RefusalCode } from '../protocol.ts'
import { clean } from '../server/board.ts'
import { withLaunchId } from './prompt.ts'
import { buildProposal, refuse } from './proposal.ts'

export interface Starter {
  propose(workspace: LocalWorkspace, slots: number): Promise<Proposal | Refusal>
  launch(workspace: LocalWorkspace, input: CrewRequests['crew.launch']['input']): Promise<LaunchReply>
  agents(): Promise<AgentChoice[]>
}

interface Installed { agents: { id: string; name: string; default: boolean }[] }
interface Catalog { models: { id: string; label: string }[] }
interface Launched {
  outcome?: { kind: 'structured' | 'terminal'; sessionId?: string }
  prompt?: { outcome: string }
}

/** Orca reports these when it cannot say whether the agent started. */
const unknownOutcome = ['agent_session_operation_unknown', 'agent_session_operation_expired', 'runtime_timeout']

const delivered = ['journaled', 'handed-to-terminal']
const lostWorkspace = ['selector_not_found', 'selector_ambiguous', 'workspace_archived', 'worktree_removal_in_progress']

/** null when the agent may be running. Orca's own text never leaves this function. */
function clearFailure(error: unknown): RefusalCode | null {
  if (!(error instanceof OrcaCliError) || error.lost || unknownOutcome.includes(error.code)) return null
  if (lostWorkspace.includes(error.code)) return 'no-workspace'
  return error.code === 'invalid_argument' ? 'invalid' : 'agent-unavailable'
}

export function createStarter(deps: StarterDeps): Starter {
  let launching = false

  async function read(workspace: LocalWorkspace, slots: number) {
    const reading = await deps.readCore(workspace.path, slots)
    const running = await deps.teamRunning(workspace, reading)
    const folders = { workspace: workspace.path, home: homedir() }
    const shown = (text: string, max: number) => clean(text, max, folders)
    return { reading, proposal: buildProposal(workspace, reading, running, slots, deps.pluginDir, shown) }
  }

  const installed = async () => (await deps.cli(['agent', 'installed'], { timeoutMs: 15_000 }) as Installed).agents

  async function models(agent: string): Promise<AgentChoice['models']> {
    try {
      const catalog = await deps.cli(['agent', 'models', '--agent', agent], { timeoutMs: 20_000 }) as Catalog
      return catalog.models.map(model => ({ id: model.id, name: model.label }))
    } catch {
      return []   // the agent still starts on its own default model
    }
  }

  async function start(workspace: LocalWorkspace, input: CrewRequests['crew.launch']['input']): Promise<LaunchReply> {
    // A model becomes its own argument and must not read as another flag.
    if (input.model !== null && !/^[^\s-]\S*$/.test(input.model)) return refuse('invalid')
    const found = await installed().catch(() => [])
    if (!found.some(agent => agent.id === input.agent)) return refuse('agent-unavailable')

    // Last look before the launch: the owner approved this exact plan and nothing else.
    const { reading, proposal } = await read(workspace, input.slots)
    if (reading.state !== 'ready' || proposal.status === 'refused') return proposal as Refusal
    if (proposal.id !== input.proposalId) return refuse('stale')

    const record: LaunchRecord = {
      id: randomBytes(6).toString('hex'), workspaceId: workspace.id, planId: reading.facts.context.planId,
      proposalId: proposal.id, nodes: proposal.nodes.map(node => node.id), agent: input.agent, model: input.model,
      status: 'starting', sessionId: null, at: deps.now(),
    }
    await deps.store.put(record)

    let status: LaunchRecord['status'] = 'uncertain'
    let sessionId: string | null = null
    let refusal: RefusalCode | null = null
    try {
      const reply = await deps.cli([
        'agent', 'launch', '--agent', input.agent, '--worktree', `id:${workspace.id}`,
        '--prompt', withLaunchId(proposal.prompt, record.id), ...(input.model ? ['--model', input.model] : []),
      ], { timeoutMs: 90_000 }) as Launched | null
      if (reply?.outcome?.kind === 'structured') sessionId = reply.outcome.sessionId ?? null
      // An agent without a confirmed brief may never open its Run, so the owner has to look.
      if (delivered.includes(reply?.prompt?.outcome ?? '')) status = 'launched'
    } catch (error) {
      refusal = clearFailure(error)
      if (refusal) status = 'failed'
    }
    // If this write fails the record stays "starting", which still blocks a second team.
    await deps.store.put({ ...record, status, sessionId }).catch(() => {})
    if (refusal) return refuse(refusal)
    return { status: status === 'launched' ? 'launched' : 'uncertain', launchId: record.id }
  }

  return {
    propose: async (workspace, slots) => (await read(workspace, slots)).proposal,

    async launch(workspace, input) {
      // Set before the first await, because two presses can arrive together.
      if (launching) return refuse('team-running')
      launching = true
      try {
        return await start(workspace, input)
      } finally {
        launching = false
      }
    },

    async agents() {
      const found = await installed()
      const choices = await Promise.all(found.map(async ({ id, name, default: isDefault }) =>
        ({ id, name, isDefault, models: await models(id) })))
      return choices.sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    },
  }
}
