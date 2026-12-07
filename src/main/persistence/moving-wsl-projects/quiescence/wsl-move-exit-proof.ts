import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'

export type WslMoveExitProof =
  | { verdict: 'exited' }
  | { verdict: 'live'; sessionIds: string[] }
  | { verdict: 'unverifiable'; reason: string }

export type WslMoveExitProofScope = {
  distro: string
  /** The move's mapped drives, from its cutover: a Windows shell in `W:\x` is in the distro. */
  mappedDrives?: readonly WslMappedDrive[]
  /** Session workspace keys: <repoId>::<path> or folder:<id>. */
  workspaceKeys: ReadonlySet<string>
  /** Cover sessions whose IDs predate the minted workspace format. */
  sessionIds: ReadonlySet<string>
}
