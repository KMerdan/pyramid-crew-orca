import type { LocalWorkspace, StarterDeps } from '../facts.ts'
import type { AgentChoice, CrewRequests, LaunchReply, Proposal, Refusal } from '../protocol.ts'

export interface Starter {
  propose(workspace: LocalWorkspace, slots: number): Promise<Proposal | Refusal>
  launch(workspace: LocalWorkspace, input: CrewRequests['crew.launch']['input']): Promise<LaunchReply>
  agents(): Promise<AgentChoice[]>
}

export function createStarter(_deps: StarterDeps): Starter {
  const refused: Refusal = { status: 'refused', code: 'invalid', nodes: [] }
  return { propose: async () => refused, launch: async () => refused, agents: async () => [] }
}
