// Journal-backed fences survive older builds rewriting the profile; freeze quiesced sessions for downgrade.

import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'

export type WslMoveScopeIds = {
  repoIds: ReadonlySet<string>
  folderWorkspaceIds: ReadonlySet<string>
}

export type WslMoveFenceState = {
  /** Read-only projects shown as Moving. */
  fenced: WslMoveScopeIds
  /** Retained for downgrade, hidden once the host owns them. */
  hidden: WslMoveScopeIds
  /** Preserve quiesced sessions through commit. */
  sessionFrozen: WslMoveScopeIds
  /** The fenced moves' folders, per distro and comparable, for a spawn that names no workspace. */
  fencedRoots: readonly WslMoveFencedRoots[]
  /** The distro whose host owns each hidden row, for the retained entry's label. */
  hostDistro: {
    repoIds: ReadonlyMap<string, string>
    folderWorkspaceIds: ReadonlyMap<string, string>
  }
}

export type WslMoveFencedRoots = {
  distro: string
  roots: readonly string[]
  /** The move's mapped drives, from its cutover: a spawn in `W:\x` names a fenced folder too. */
  mappedDrives?: readonly WslMappedDrive[]
}
