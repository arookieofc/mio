/** How this copy of Mio was installed; decides the last step the user takes to delete the app. */
export type MioUninstallInstallKind =
  | 'mac-app'
  | 'mac-homebrew'
  | 'windows-installer'
  | 'linux-appimage'
  | 'linux-package'
  | 'unknown'

/** One part of the cleanup, run in this order. */
export type MioUninstallStep =
  | 'agent-hooks'
  | 'cli-command'
  | 'background-service'
  | 'hook-scripts'
  | 'ssh-hosts'
  | 'terminal-daemon'

export const MIO_UNINSTALL_STEPS: readonly MioUninstallStep[] = [
  'agent-hooks',
  'cli-command',
  'background-service',
  'hook-scripts',
  'ssh-hosts',
  // Last, so no other step depends on it; it ends the user's open terminals.
  'terminal-daemon'
]

/**
 * `kept-shared`: another Mio build still uses it, so it stays.
 * `needs-user`: Mio can't do it from here (an offline SSH host); the entry names what to run.
 */
export type MioUninstallEntryState = 'present' | 'removed' | 'kept-shared' | 'needs-user' | 'error'

/** A file Mio changes; `mioData` is set when it sits in Mio's own data folder. */
export type MioUninstallPath = {
  /** The full path, with the home folder shown as `~`. */
  path: string
  /** `relative` is the part after the account home or the data folder. */
  mioData: { kind: 'codex-account' | 'app-data'; relative: string } | null
}

export type MioUninstallAgentEntry = {
  agent: string
  /** Every file Mio changes or deletes for this agent. */
  paths: MioUninstallPath[]
  state: MioUninstallEntryState
  /** One short line, e.g. "Permission denied". */
  detail: string | null
}

export type MioUninstallHostEntry = {
  hostId: string
  label: string
  connected: boolean
  state: MioUninstallEntryState
  detail: string | null
}

export type MioUninstallSimpleEntry = {
  /** What the row shows on the right: a path, a command name, or a service label. */
  location: string
  state: MioUninstallEntryState
  detail: string | null
}

/** What would change, and after a step runs, what did. Steps with nothing to do are null or empty. */
export type MioUninstallPlan = {
  installKind: MioUninstallInstallKind
  agents: MioUninstallAgentEntry[]
  cliCommand: (MioUninstallSimpleEntry & { commandName: string }) | null
  backgroundService: MioUninstallSimpleEntry | null
  hookScripts: MioUninstallSimpleEntry | null
  hosts: MioUninstallHostEntry[]
  /** This machine's terminal daemon, present only while one is running; stopping it ends open terminals. */
  terminalDaemon: MioUninstallSimpleEntry | null
  /** Set when another Mio build (stable, RC or dev) still uses the shared hooks. */
  otherMioBuildName: string | null
  /** The app bundle, AppImage or install folder to reveal, when there is one. */
  appPath: string | null
  /** The command that deletes the app when the OS needs one (Homebrew, apt, dnf). */
  removeAppCommand: string | null
}

export type MioUninstallRunStepArgs = {
  step: MioUninstallStep
  /** Retry only these agents or hosts. */
  only?: string[]
}

export type MioUninstallFinishAction = 'quit' | 'reveal-app' | 'open-windows-uninstaller'
