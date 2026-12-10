import type { TerminalLaunchResult } from '../../../agent-session/lifecycle/agent-session-resume'

export type PtySessionConnectResult = TerminalLaunchResult & {
  id: string
  /** Which lifetime of `id` this reply named; absent when the execution host predates the field. */
  incarnationId?: string
  /** The provider adopted an existing session rather than creating a fresh one.
   *  Startup commands may be ignored; recovery still requires separate ownership evidence. */
  isReattach?: boolean
  snapshot?: string
  snapshotCols?: number
  snapshotRows?: number
  /** Normal-buffer history and mode preamble before an alternate-screen frame. */
  snapshotPrefixAnsi?: string
  /** Visual alternate-screen frame. Both fields are absent on older hosts. */
  snapshotFrameAnsi?: string
  /** Live state to append when omitting `snapshotFrameAnsi`. */
  snapshotFrameRestoreAnsi?: string
  /** Owner-proven Kitty flags at main’s reconciled renderer snapshotSeq; older-host omission remains unknown. */
  snapshotKittyKeyboardFlags?: number
  snapshotTerminalOwner?: 'shell'
  snapshotSeq?: number
  isAlternateScreen?: boolean
  sessionExpired?: boolean
  coldRestore?: { scrollback: string; cwd: string; cols?: number; rows?: number }
  replay?: string
  startupCwdFallback?: { kind: 'worktree'; cwd: string }
  /** Write daemon’s trailing partial escape after reset so racing live bytes can complete it (#7329). */
  pendingEscapeTailAnsi?: string
}
