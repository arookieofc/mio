import { MIOD_MIGRATION_BLOB_KIND_CONTRACTS } from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import type { PersistedState } from '../../../../shared/mio-profiles/persisted-state-types'
import { parsePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import { getDaemonHistoryDir } from '../../../daemon/launch/daemon-launch-paths'
import { getHistoryRoot } from '../../../pty/history/terminal-history-paths'
import type { StoreRuntimeState } from '../../loading-store/store-runtime-state'
import {
  findMiodMigrationImportReceipt,
  isMiodMigrationCommitDurable
} from '../catalog-commit/miod-catalog-receipt-ledger'
import { installMiodMigrationReceivedBlobs } from './miod-migration-blob-installers'
import { listMiodMigrationReceivedBlobNames } from './miod-migration-blob-staging'
import type { MiodMigrationRequestIdentity } from './miod-migration-staged-file'

type MiodMigrationBlobInstallRuntime = Pick<
  StoreRuntimeState,
  | 'state'
  | 'miodMigrationBlobRoot'
  | 'miodTerminalRestoreHints'
  | 'paneShellPath'
  | 'deferredShellHistoryWorktreeIds'
  | 'writeGeneration'
  | 'lastDurableWriteGeneration'
  | 'miodMigrationCommitWriteGenerations'
>

type ClockOptions = { now?: () => Date }
type InstallOptions = ClockOptions & {
  /** Defer history installation while shells run in its worktree. */
  worktreeHasLiveShells?: (worktreeId: string) => boolean
}

const miodMigrationBlobInstallContext = Symbol('MiodMigrationBlobInstallPersistence')
type MiodMigrationBlobInstallContext = {
  runtime: MiodMigrationBlobInstallRuntime
}

export class MiodMigrationBlobInstallPersistence {
  readonly [miodMigrationBlobInstallContext]: MiodMigrationBlobInstallContext

  constructor(runtime: MiodMigrationBlobInstallRuntime) {
    this[miodMigrationBlobInstallContext] = { runtime }
  }

  /** Wait for durable commit or a restart could lose both the catalog and its consumed blobs. */
  installMiodMigrationReceivedBlobs(
    manifest: MiodMigrationManifest,
    options: InstallOptions = {}
  ): void {
    const receipt = findMiodMigrationImportReceipt(
      this[miodMigrationBlobInstallContext].runtime.state,
      manifest
    )
    if (receipt?.manifestSha256 !== manifest.manifestSha256) {
      return
    }
    installCommitted(this[miodMigrationBlobInstallContext].runtime, manifest, options)
  }

  /** Recover interrupted installs; disk-loaded receipts already prove durability. */
  installPendingMiodMigrationReceivedBlobs(options: InstallOptions = {}): void {
    const { runtime } = this[miodMigrationBlobInstallContext]
    for (const receipt of [
      ...(runtime.state.miodMigrationImportReceipts ?? []),
      ...(runtime.state.miodMigrationEvictedReceipts ?? [])
    ]) {
      try {
        installCommitted(runtime, receipt, options)
      } catch (error) {
        console.error(
          `[miod-migration] installing received blobs for ${receipt.migrationId} failed:`,
          error
        )
      }
    }
  }

  /** Only the runtime installs pending shell history. */
  hasPendingMiodMigrationShellHistory(): boolean {
    const { runtime } = this[miodMigrationBlobInstallContext]
    return [
      ...(runtime.state.miodMigrationImportReceipts ?? []),
      ...(runtime.state.miodMigrationEvictedReceipts ?? [])
    ].some((receipt) =>
      listMiodMigrationReceivedBlobNames(
        runtime.miodMigrationBlobRoot,
        receipt,
        'shell-history'
      ).some((key) => MIOD_MIGRATION_BLOB_KIND_CONTRACTS['shell-history'].key.test(key))
    )
  }

  installDeferredMiodMigrationShellHistory(worktreeId: string, options: InstallOptions = {}): void {
    const { runtime } = this[miodMigrationBlobInstallContext]
    if (runtime.deferredShellHistoryWorktreeIds.has(worktreeId)) {
      this.installPendingMiodMigrationReceivedBlobs(options)
    }
  }

  /** Read without consuming. */
  peekMiodMigrationTerminalRestoreHint(
    paneKey: string,
    worktreeId: string,
    options: ClockOptions = {}
  ): string | null {
    return this[miodMigrationBlobInstallContext].runtime.miodTerminalRestoreHints.peek(
      paneKey,
      worktreeId,
      clock(options)
    )
  }

  /** Consume after spawn, even if it used a different cwd. */
  consumeMiodMigrationTerminalRestoreHint(paneKey: string, options: ClockOptions = {}): void {
    this[miodMigrationBlobInstallContext].runtime.miodTerminalRestoreHints.consume(
      paneKey,
      clock(options)
    )
  }
}

function installCommitted(
  runtime: MiodMigrationBlobInstallRuntime,
  migration: MiodMigrationRequestIdentity,
  options: InstallOptions
): void {
  if (!isMiodMigrationCommitDurable(runtime, migration)) {
    return
  }
  installMiodMigrationReceivedBlobs({
    migration,
    root: runtime.miodMigrationBlobRoot,
    terminalRestoreHints: runtime.miodTerminalRestoreHints,
    shellHistoryRoot: getHistoryRoot(),
    terminalHistoryRoot: getDaemonHistoryDir(),
    paneShellPath: () => runtime.paneShellPath(runtime.state.settings?.terminalDefaultShell),
    worktreeHasLiveShells: options.worktreeHasLiveShells,
    deferredShellHistoryWorktreeIds: runtime.deferredShellHistoryWorktreeIds,
    paneWorktreeId: (paneKey) => findPaneWorktreeId(runtime.state, paneKey),
    workspacePath: (worktreeId) => findWorkspacePath(runtime.state, worktreeId),
    now: clock(options)
  })
}

function clock(options: ClockOptions): number {
  return (options.now ?? (() => new Date()))().getTime()
}

// A git worktree id carries its path; a folder workspace's is on its record.
function findWorkspacePath(state: PersistedState, worktreeId: string): string | null {
  const separator = worktreeId.indexOf('::')
  if (separator > 0) {
    return worktreeId.slice(separator + 2) || null
  }
  return state.folderWorkspaces.find((folder) => folder.id === worktreeId)?.folderPath ?? null
}

// The commit merged the moved session in with its worktree ids unchanged.
function findPaneWorktreeId(state: PersistedState, paneKey: string): string | null {
  const tabId = parsePaneKey(paneKey)?.tabId
  if (!tabId) {
    return null
  }
  const sessions = [state.workspaceSession, ...Object.values(state.workspaceSessionsByHostId ?? {})]
  for (const session of sessions) {
    for (const [worktreeId, tabs] of Object.entries(session?.tabsByWorktree ?? {})) {
      if (tabs.some((tab) => tab.id === tabId)) {
        return worktreeId
      }
    }
  }
  return null
}
