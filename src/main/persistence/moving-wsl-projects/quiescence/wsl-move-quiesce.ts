// Fence, Sleep, then prove exit; refusal lifts the fence but leaves already-slept workspaces restorable.
import type { WslMoveCutover } from '../../../../shared/wsl-move/wsl-move-cutover'
import type { WslMoveExitProof, WslMoveExitProofScope } from './wsl-move-exit-proof'
import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'
import type {
  WslMoveRestoreHintCapture,
  WslMoveRestoreHintPane
} from '../terminal-state/wsl-move-restore-hints'
import type { WslMoveGateInputs } from './wsl-move-terminal-gate'

export type WslMoveQuiesceScope = {
  workspaceIds: readonly string[]
  workspaceKeys: ReadonlySet<string>
  /** Capture daemon session and distro before Sleep. */
  panes: readonly WslMoveRestoreHintPane[]
}

export type WslMoveQuiesceDeps = {
  gateInputs: () => Promise<WslMoveGateInputs>
  /** Return failed workspaces; reject if the renderer cannot answer. */
  sleepWorkspaces: (workspaceIds: readonly string[]) => Promise<{ failedWorktreeIds: string[] }>
  /** Include degraded-mode PTYs absent from daemon censuses. */
  livePtyIds: (workspaceIds: readonly string[]) => readonly string[]
  captureRestoreHints: (
    panes: WslMoveQuiesceScope['panes'],
    distro: string,
    mappedDrives: readonly WslMappedDrive[]
  ) => Promise<WslMoveRestoreHintCapture>
  proveExited: (scope: WslMoveExitProofScope) => Promise<WslMoveExitProof>
  writeCutover: (cutover: WslMoveCutover) => void
  removeCutover: (migrationId: string) => void
  now: () => Date
  /** Between Sleep attempts; tests skip the wait. */
  wait?: (ms: number) => Promise<void>
}

// The durable journal cannot serialize concurrent quiesces within this process.
