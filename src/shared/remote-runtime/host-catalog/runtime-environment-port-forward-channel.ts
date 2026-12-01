import type { PortForwardEntry } from '../ssh/ssh-types'

/** Main → renderer: a paired server's forwards to this computer changed. */
export const RUNTIME_ENVIRONMENT_PORT_FORWARDS_CHANGED_CHANNEL =
  'runtimeEnvironments:portForwardsChanged'

export type RuntimeEnvironmentPortForwardsChanged = {
  environmentId: string
  forwards: PortForwardEntry[]
  /** A restore moved forwards off busy ports here; take them once to tell the person. */
  movesPending?: true
}

/** A restored forward that now listens on another port here, because its own was in use. */
export type RestoredPortForwardMove = {
  environmentId: string
  remotePort: number
  previousLocalPort: number
  localPort: number
}

/** A forward one session opened for itself; `session` keeps it separate from the Ports tab's. */
export type RuntimeEnvironmentPortForwardTarget = {
  environmentId: string
  remotePort: number
  localPort?: number
  remoteHost?: string
  label?: string
  session?: string
}

/**
 * A paired server's forwards to this computer. Absent from clients that cannot forward — the local
 * Tauri build keeps none — so every caller guards for it and reports the feature as unavailable.
 */
export type RuntimeEnvironmentPortForwardsApi = {
  list: () => Promise<PortForwardEntry[]>
  add: (args: RuntimeEnvironmentPortForwardTarget) => Promise<PortForwardEntry>
  update: (args: RuntimeEnvironmentPortForwardTarget & { id: string }) => Promise<PortForwardEntry>
  remove: (args: { id: string }) => Promise<void>
  /** Reuses a forward of that port, or opens one, for the session that asks. */
  ensure: (args: RuntimeEnvironmentPortForwardTarget) => Promise<{
    entry: PortForwardEntry
    created: boolean
  }>
  /** Closes the forwards one session opened, leaving the Ports tab's own alone. */
  endSession: (args: { session: string }) => Promise<void>
  onChanged: (callback: (change: RuntimeEnvironmentPortForwardsChanged) => void) => () => void
  /** Forwards a restore moved off busy local ports; taken once so one window tells the person. */
  takeRestoredMoves: () => Promise<RestoredPortForwardMove[]>
}
