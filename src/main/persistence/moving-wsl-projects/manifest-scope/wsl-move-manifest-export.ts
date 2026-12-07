import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'

export type WslMoveManifestExportRequest = {
  migrationId: string
  now: () => Date
  distro: string
  /** The host record's registry id, when known. */
  distroGuid?: string
  /** The `wsl:<distro>` environment id. */
  destinationEnvironmentId: string
  /** planWslMove's plan.generation. */
  generation: number
  /** plan.repoIds: the exact scope. */
  repoIds: readonly string[]
  folderWorkspaceIds: readonly string[]
  /** Slept panes' daemon history: their only copy of the scrollback. */
  daemonHistoryLeaf?: (tabId: string, leafId: string) => boolean
  /** The plan's drives mapped into the distro; their paths export as the share's. */
  mappedDrives?: readonly WslMappedDrive[]
}

export type WslMoveManifestExport = {
  /** Signed; its source scope is exactly the request's, its paths rewritten to the distro's. */
  manifest: MiodMigrationManifest
  /** User-facing reasons for state the manifest cannot carry. Non-empty: the driver refuses. */
  blockers: string[]
  /** What the Sleep relay takes: every worktree id and `folder:<id>` key in scope (UNC form). */
  workspaceIds: string[]
  /** The same workspaces as pty session ids mint them: worktree ids and `folder:<id>` keys. */
  workspaceKeys: string[]
  /** For shell-history blobs: each UNC worktree id and the Linux one the host holds. */
  worktrees: { sourceWorktreeId: string; destinationWorktreeId: string }[]
  /** Moved disabled (the wire carries no enabled automation); re-enable on the host after commit. */
  automationsToReenable: string[]
  /** The mapped drive letters the export's paths named: the only ones the move journals. */
  mappedDriveLetters?: string[]
}

/** The plan names a project or folder that is no longer a local row of this distro. */
export class WslMoveScopeChangedError extends Error {
  constructor(readonly missingIds: readonly string[]) {
    super('Some projects in this move changed since it was planned. Review the move again.')
    this.name = 'WslMoveScopeChangedError'
  }
}
