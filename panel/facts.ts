// What the Pyramid reader hands to the board and to the team starter.
// It comes from crew_board.py, which uses core_reader.py. Never call pyramid.py
// directly: an ordinary inspect can recover or write project files.
// Worker side only: it holds local paths and must never reach the panel.
import type { Models, Problem, SeatName, TaskRow } from './protocol.ts'

export interface CoreGroup {
  ids: string[]
  joinGate: string | null
  isolation: 'separate-worktrees' | 'shared-read-only'
}

export interface CoreFacts {
  root: string
  runtime: string
  /** Changes whenever the plan, graph or its context changes. */
  context: { id: string; planId: string; planRevision: number; graphVersion: number }
  lifecycle: 'active' | 'completed' | 'archived'
  title: string
  goal: string | null
  progress: { implemented: number; executable: number; verified: number; primary: number }
  tasks: TaskRow[]
  /** Core's own order for the requested number of seats. Never regrouped. */
  groups: CoreGroup[]
  serial: string[]
  pendingAudits: string[]
  closureReady: boolean
  models: Models | null
}

export type CoreReading =
  | { state: 'none' }
  | { state: 'unreadable'; problem: Problem }
  | { state: 'ready'; facts: CoreFacts }

export interface LocalWorkspace { id: string; name: string; branch: string; path: string; isLocal: boolean }

/** Written before a launch and updated after it, so a crash never hides a running team. */
export interface LaunchRecord {
  id: string
  workspaceId: string
  planId: string
  proposalId: string
  nodes: string[]
  agent: string
  model: string | null
  /**
   * failed: Orca refused before anything started. dismissed: the owner checked
   * and no team is running. Neither ever counts as a team.
   */
  status: 'starting' | 'launched' | 'uncertain' | 'failed' | 'dismissed'
  sessionId: string | null
  at: number
}

/** The coordinator puts this in its Run's objective. It is the only link from a Run to a launch. */
export const runTag = (launchId: string) => `[crew:${launchId}]`
export const launchIdPattern = /\[crew:([0-9a-f]{12})\]/

/** Ends the first line of a worker's task, which Orca uses as its title. The only source of a worker's seat. */
export const seatTag = (seat: SeatName, nodeId: string | null) => `[seat:${seat}${nodeId ? ` ${nodeId}` : ''}]`
export const seatPattern = /\[seat:([a-z]+)(?: ([A-Z][A-Z0-9-]{0,79}))?\]/

/** One read or one launch through Orca's CLI, always `--environment local --json`. Resolves to `result`. */
export type OrcaCli = (args: string[], options?: { timeoutMs?: number; signal?: AbortSignal }) => Promise<unknown>

/** code is Orca's error code. lost means the reply never came, so the effect is unknown. */
export class OrcaCliError extends Error {
  code: string
  lost: boolean
  constructor(code: string, lost = false) {
    super(code)
    this.code = code
    this.lost = lost
  }
}

export interface LaunchStore {
  list(): Promise<LaunchRecord[]>
  put(record: LaunchRecord): Promise<void>
}

export interface StarterDeps {
  cli: OrcaCli
  readCore(root: string, slots: number): Promise<CoreReading>
  store: LaunchStore
  /**
   * The only judge of whether an earlier team blocks a new one. True for a
   * starting or uncertain record, for a launched one whose Run has not settled
   * or not appeared yet, and when that cannot be read.
   */
  teamRunning(workspace: LocalWorkspace): Promise<boolean>
  /** Folder with the packaged pyramid-crew SKILL.md and its references. */
  skillDir: string
  now(): number
}
