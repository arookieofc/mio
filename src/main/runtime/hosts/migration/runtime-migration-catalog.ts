import type {
  MiodMigrationCatalogAbortResult,
  MiodMigrationCatalogReference,
  MiodMigrationCatalogReferenceAbortResult,
  MiodMigrationCatalogState,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'
import type {
  MiodMigrationSnapshotChunkRequest,
  MiodMigrationSnapshotChunkResult
} from '../../../../shared/miod-migration/miod-migration-scrollback'
import type {
  MiodMigrationBlobChunkRequest,
  MiodMigrationBlobChunkResult,
  MiodMigrationBlobDescriptor
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import {
  abortStagedMiodMigrationCatalogByReferenceDurably,
  abortStagedMiodMigrationCatalogDurably,
  commitStagedMiodMigrationCatalogDurably,
  getMiodMigrationCatalogState,
  stageMiodMigrationCatalogDurably
} from './miod-migration-catalog-import'
import { MioRuntimeWithResolveExitWaiters } from '../../terminal/wait/terminal-wait-settlements'
import type { RuntimeStore } from '../../construction/runtime-store-contract'

type MigrationStoreKey =
  | 'stageMiodMigrationCatalog'
  | 'commitStagedMiodMigrationCatalog'
  | 'stageMiodMigrationSnapshotChunk'
  | 'stageMiodMigrationBlobChunk'
  | 'abortStagedMiodMigrationCatalog'
  | 'abortStagedMiodMigrationCatalogByReference'
  | 'getMiodMigrationCatalogState'
  | 'flushPendingOrThrowAsync'

export abstract class MioRuntimeWithMigrationCatalog extends MioRuntimeWithResolveExitWaiters {
  async stageMiodMigrationCatalog(
    manifest: MiodMigrationManifest,
    options: { signal?: AbortSignal } = {}
  ): Promise<MiodMigrationCatalogState> {
    return stageMiodMigrationCatalogDurably({
      store: this.requireMigrationStore('stageMiodMigrationCatalog', 'flushPendingOrThrowAsync'),
      manifest,
      signal: options.signal
    })
  }

  async commitStagedMiodMigrationCatalog(
    manifest: MiodMigrationManifest,
    options: {
      signal?: AbortSignal
      expectedBlobs?: readonly MiodMigrationBlobDescriptor[]
    } = {}
  ): Promise<MiodMigrationCatalogState> {
    return commitStagedMiodMigrationCatalogDurably({
      store: this.requireMigrationStore(
        'commitStagedMiodMigrationCatalog',
        'flushPendingOrThrowAsync'
      ),
      manifest,
      signal: options.signal,
      expectedBlobs: options.expectedBlobs,
      worktreeHasLiveShells: this.migrationWorktreeHasLiveShells,
      onDurableCommit: () => {
        this.invalidateResolvedWorktreeCache()
        this.notifyReposChanged()
      }
    })
  }

  stageMiodMigrationSnapshotChunk(
    request: MiodMigrationSnapshotChunkRequest
  ): MiodMigrationSnapshotChunkResult {
    // SAFETY: The virtual Store may differ from the checked Store; preserve its native failure.
    return this.requireMigrationStore('stageMiodMigrationSnapshotChunk')
      .stageMiodMigrationSnapshotChunk!(request)
  }

  stageMiodMigrationBlobChunk(
    request: MiodMigrationBlobChunkRequest
  ): MiodMigrationBlobChunkResult {
    // SAFETY: The virtual Store may differ from the checked Store; preserve its native failure.
    return this.requireMigrationStore('stageMiodMigrationBlobChunk').stageMiodMigrationBlobChunk!(
      request
    )
  }

  async abortStagedMiodMigrationCatalog(
    manifest: MiodMigrationManifest,
    options: { signal?: AbortSignal } = {}
  ): Promise<MiodMigrationCatalogAbortResult> {
    return abortStagedMiodMigrationCatalogDurably({
      store: this.requireMigrationStore(
        'abortStagedMiodMigrationCatalog',
        'flushPendingOrThrowAsync'
      ),
      manifest,
      signal: options.signal
    })
  }

  async abortStagedMiodMigrationCatalogByReference(
    reference: MiodMigrationCatalogReference,
    options: { signal?: AbortSignal } = {}
  ): Promise<MiodMigrationCatalogReferenceAbortResult> {
    return abortStagedMiodMigrationCatalogByReferenceDurably({
      store: this.requireMigrationStore(
        'abortStagedMiodMigrationCatalogByReference',
        'flushPendingOrThrowAsync'
      ),
      reference,
      signal: options.signal
    })
  }

  getMiodMigrationCatalogState(manifest: MiodMigrationManifest): MiodMigrationCatalogState {
    return getMiodMigrationCatalogState({
      store: this.requireMigrationStore('getMiodMigrationCatalogState'),
      manifest,
      worktreeHasLiveShells: this.migrationWorktreeHasLiveShells
    })
  }

  /** Install deferred migrated history after host-shell discovery; unanswered inventory retries on the next catalog query. */
  async installPendingMiodMigrationShellHistory(): Promise<void> {
    const store = this.store
    // Every daemon start calls this; no pending blobs must cost no inventory.
    if (
      !store?.installPendingMiodMigrationReceivedBlobs ||
      !store.hasPendingMiodMigrationShellHistory?.()
    ) {
      return
    }
    // Inventory first to find restart-surviving shells; real worktrees preserve their restored orchestration receipts.
    if (
      this.ptyController?.listProcesses &&
      !(await this.refreshPtyWorktreeRecordsWithControllerInventory([
        ...(await this.getResolvedWorktreeMap()).values()
      ]))
    ) {
      console.warn('[miod-migration] shell history waits: the terminal inventory did not answer')
      return
    }
    store.installPendingMiodMigrationReceivedBlobs({
      worktreeHasLiveShells: this.migrationWorktreeHasLiveShells
    })
  }

  override onPtyExit(
    ...args: Parameters<MioRuntimeWithResolveExitWaiters['onPtyExit']>
  ): ReturnType<MioRuntimeWithResolveExitWaiters['onPtyExit']> {
    const worktreeId = this.ptysById.get(args[0])?.worktreeId
    const result = super.onPtyExit(...args)
    if (worktreeId) {
      try {
        this.store?.installDeferredMiodMigrationShellHistory?.(worktreeId, {
          worktreeHasLiveShells: this.migrationWorktreeHasLiveShells
        })
      } catch (error) {
        console.error('[miod-migration] installing deferred shell history failed:', error)
      }
    }
    return result
  }

  // Migrated history belongs here; same-id SSH twins never write it.
  private readonly migrationWorktreeHasLiveShells = (worktreeId: string): boolean =>
    this.getLivePtyIdsForWorktree(worktreeId, undefined, { resolvedConnectionId: null }).size > 0

  // Check the captured Store, not a potentially different virtual return.
  private requireMigrationStore(...methods: MigrationStoreKey[]): RuntimeStore {
    const store = this.store
    if (!store || methods.some((method) => typeof store[method] !== 'function')) {
      throw new Error('runtime_unavailable')
    }
    return this.requireStore()
  }
}
