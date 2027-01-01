// The one contract between the Crew worker, the team starter and the sidebar.
// Change it only on the integration branch. Everything here crosses the panel
// boundary as JSON: no functions, no undefined, no raw Orca or Pyramid replies.

export type Language = 'ja' | 'en'

/** Pyramid Task's four model routes. Monitor calls them Plan, Build, Verify, Advise. */
export type Stage = 'plan' | 'execute' | 'check' | 'advise'

/** A seat is who sits at the table. A stage is which Pyramid model does the work. */
export type SeatName =
  | 'coordinator' | 'builder'
  | 'architect' | 'verifier'        // before building: propose, then challenge the contract
  | 'reproducer' | 'tracer'         // one discrepancy
  | 'behavior' | 'integration'      // fresh, independent checks of the combined result

/** Something that could not be read. The rest of the board stays valid. */
export type Problem =
  | 'orca-cli-missing' | 'orca-unreachable' | 'orca-partial'
  | 'python-missing' | 'core-missing' | 'core-unsupported' | 'core-unreadable' | 'core-changed'
  | 'models-unknown' | 'remote-workspace'

export type TaskState =
  | 'ready' | 'working' | 'paused' | 'needs-rework'
  | 'locked'                        // waits for other tasks, nothing is wrong
  | 'blocked'                       // somebody has to solve something
  | 'awaiting-check'                // implemented, not accepted
  | 'verified'

export interface TaskRow {
  id: string
  title: string
  kind: string
  stage: Stage | null
  state: TaskState
  gate: boolean
  claimed: boolean
}

export interface Models {
  host: 'codex' | 'claude'
  /** What the owner chose for this intent, as Pyramid stores it. */
  roles: Record<Stage, string>
}

export interface Project {
  /** none: no Pyramid plan here. unreadable: see problems. */
  state: 'none' | 'unreadable' | 'ready'
  title: string | null
  goal: string | null
  lifecycle: 'active' | 'completed' | 'archived' | null
  progress: { implemented: number; executable: number; verified: number; primary: number } | null
  tasks: TaskRow[]
  tasksOmitted: number
  /** null when the intent has no recorded choice or it cannot be confirmed. Never guess. */
  models: Models | null
}

export interface Member {
  /** Dispatch ID for a worker, launch ID for a coordinator. Unique within the board. */
  key: string
  name: string
  seat: SeatName | null
  task: string | null
  nodeId: string | null
  /**
   * waiting: needs an answer. idle: ended its turn without a report and Orca
   * wakes it, the normal state of a coordinator while its team works.
   * reported: finished talking. It never means accepted.
   */
  state: 'starting' | 'working' | 'waiting' | 'idle' | 'reported' | 'failed' | 'lost' | 'unknown'
  agent: string | null
  model: string | null
  since: number | null
  /** What crew.open can bring up. Orca cannot show one chat, only its workspace. */
  opens: 'terminal' | 'workspace' | null
  /** Title of its chat in Orca, so that the owner can find it there. */
  chat: string | null
}

export interface Question {
  id: string
  /** Member.key of the asker, or null if it cannot be matched. */
  from: string | null
  text: string
  askedAt: number | null
}

export interface TeamRun {
  /** Orca's Run ID. Equal to launchId while no Run of that launch is known. */
  id: string
  /** Without the launch tag. */
  objective: string
  /** launched: started from this panel. workers: a worker sits in this workspace or its child. */
  link: 'launched' | 'workers'
  /** stalled: not settled, yet nobody works and nothing is asked. */
  state: 'starting' | 'active' | 'waiting' | 'stalled' | 'settled' | 'unknown'
  coordinator: Member | null
  members: Member[]
  questions: Question[]
  createdAt: number | null
  /** Set when this panel started it. crew.dismiss takes it. */
  launchId: string | null
  /** The owner may declare it over: this panel started it and nobody is seen working in it. */
  dismissable: boolean
}

export interface NextStep {
  code:
    | 'answer-question' | 'wait-for-team' | 'review-report' | 'reconcile'
    | 'run-check' | 'start-team' | 'resolve-blocker' | 'confirm-close'
    | 'complete'                    // every check of the plan passed
    | 'plan-ended'                  // archived, finished or not
    | 'no-plan' | 'unknown'
  /** none together with unknown means that nobody can tell, not that nothing is needed. */
  owner: 'you' | 'coordinator' | 'member' | 'none'
  member: string | null
  nodes: string[]
}

export interface Board {
  schema: 'crew-board-v1'
  /** null when no workspace is focused. Every other field then is empty. */
  workspace: { id: string; name: string; branch: string } | null
  project: Project
  /** Newest first. Only Runs tied to this workspace. */
  runs: TeamRun[]
  /** Runs with nothing that ties them to a workspace. A count only. null when Orca could not be read. */
  unlinkedRuns: number | null
  next: NextStep
  problems: Problem[]
  observedAt: number
}

export interface Seat {
  seat: SeatName
  stage: Stage | null
  nodeId: string | null
  /** Recorded Pyramid choice for the stage, or null when unknown. */
  model: string | null
  starts: 'now' | 'after-build'
}

export type ProposalKind = 'build' | 'verify' | 'investigate' | 'plan'

export type Warning =
  | 'models-unknown'                // the coordinator must ask before routed work
  | 'serial-only'                   // Core offers no safe parallel group
  | 'needs-isolation'               // each writer needs its own worktree
  | 'fewer-seats-than-asked'

export interface Proposal {
  status: 'proposal'
  /** SHA-256 over workspace, context, nodes, seats, slots and prompt. Launch must match it. */
  id: string
  kind: ProposalKind
  nodes: { id: string; title: string; kind: string }[]
  joinGate: { id: string; title: string } | null
  /** Participants at once, coordinator included. */
  slots: number
  seats: Seat[]
  /** The host the recorded models belong to. Another coordinator agent cannot use them. */
  host: Models['host'] | null
  warnings: Warning[]
  /** Exactly what the coordinator will receive. Shown before the owner confirms. */
  prompt: string
}

export type RefusalCode =
  | 'no-workspace' | 'remote-workspace' | 'no-plan' | 'core-unreadable' | 'intent-inactive'
  | 'nothing-ready' | 'work-in-progress'   // claims, paused work or a live team: reconcile first
  | 'team-running' | 'stale' | 'agent-unavailable' | 'invalid'

export interface Refusal { status: 'refused'; code: RefusalCode; nodes: string[] }

export interface AgentChoice { id: string; name: string; isDefault: boolean; models: { id: string; name: string }[] }

export type LaunchReply =
  | { status: 'launched'; launchId: string }
  /** The reply was lost. The team may be running. Never retried automatically. */
  | { status: 'uncertain'; launchId: string }
  | Refusal

export interface CrewRequests {
  'crew.board': { input: null; output: Board }
  'crew.open': { input: { key: string }; output: { shown: 'terminal' | 'workspace' | null } }
  'crew.agents': { input: null; output: { agents: AgentChoice[] } }
  'crew.proposal': { input: { slots: number }; output: Proposal | Refusal }
  /** The owner looked and no team is running. Refused once the launch has a Run. */
  'crew.dismiss': { input: { launchId: string }; output: { dismissed: boolean } }
  'crew.launch': { input: { proposalId: string; slots: number; agent: string; model: string | null }; output: LaunchReply }
}

export interface CrewEvents {
  /** Something may have changed. The panel asks for a fresh board. */
  'crew.changed': { at: number }
}
