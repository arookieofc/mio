import type { PtySubprocessOptions } from '../pty-subprocess/pty-subprocess'
import type { SubprocessHandle } from '../sessions/session-subprocess-handle'
import type { TakePendingOutputResult } from '../protocol/daemon-rpc-contract'
import type { TerminalSnapshot } from '../protocol/terminal-snapshot'
import type { TerminalSpawnGate } from '../admission/terminal-spawn-gate'

export type TerminalHostOptions = {
  spawnSubprocess: (
    opts: Omit<PtySubprocessOptions, 'onMacosTccSpawnStrategy'>
  ) => SubprocessHandle | Promise<SubprocessHandle>
  // Login-session death detection needs exits even when no viewer is attached.
  onSessionReaped?: (sessionId: string) => void
  /** A watched foreground agent's process exited; the session itself lives on. */
  onSessionForegroundChange?: (sessionId: string) => void
  /** Use an injected file-log sink because detached daemon stdio is ignored. */
  reportReadinessEvent?: (event: string, details: Record<string, unknown>) => void
  // Finish shutdown checkpoints in-process before native teardown.
  onFinalCheckpoint?: (
    sessionId: string,
    snapshot: TerminalSnapshot,
    records: TakePendingOutputResult['records']
  ) => void
  /** Charged only on the branch that forks; attach and adoption never reach it. */
  spawnGate?: TerminalSpawnGate
  // Allow deterministic eviction tests without creating thousands of sessions.
  maxTombstones?: number
}
