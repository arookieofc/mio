export type WslMoveRestoreHint = { paneKey: string; cwd: string }

export type WslMoveRestoreHintPane = {
  paneKey: string
  sessionId: string
  /** Daemon-reported distro; null means a native shell. */
  wslDistro?: string | null
  /**
   * The folder the pane's shell was in, read inside the distro right before Sleep. Bash on the
   * bridge reports none, so without it the checkpoint keeps only the spawn folder.
   */
  shellCwd?: string
}

export type WslMoveRestoreHintCapture = {
  hints: WslMoveRestoreHint[]
  /** Preview warns, but unreadable checkpoints do not block the move. */
  unreadablePaneKeys: string[]
  /** No usable cwd in the moved distro; restore at workspace root. */
  noCwdPaneKeys: string[]
  /** Checkpoint may predate the shell's last cwd. */
  staleCwdPaneKeys: string[]
}
