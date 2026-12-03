// Export copies of relay-hosted SSH state without mutating source rows.
import {
  MIOD_MIGRATION_SCROLLBACK_CHUNK_BYTES,
  type MiodMigrationTerminalScrollbackSnapshot
} from '../../../../../shared/miod-migration/miod-migration-scrollback'
import type {
  MiodMigrationCatalogPayload,
  MiodMigrationDormantStatePayload,
  MiodMigrationManifest,
  MiodMigrationManifestSource
} from '../../../../../shared/miod-migration/miod-migration-manifest'
import { assertMiodMigrationManifestDigest } from '../../../../miod/migration/miod-migration-manifest-digest'
import type { StoreRuntimeState } from '../../../loading-store/store-runtime-state'
import {
  collectMiodMigrationUntransferredDependencyCensus,
  type MiodMigrationSourceDependencyCensus
} from '../sessions/miod-source-dependency-census'
import {
  collectMiodMigrationSourceDormantState,
  type MiodMigrationSourceDormantInspection
} from '../dormancy/miod-source-dormant-state'
import { readMiodMigrationSourceScrollbackChunk } from '../scrollback/miod-source-scrollback-state'
import { createMiodMigrationDeltaView, type MiodMigrationDeltaView } from './miod-source-delta-view'
import { syncMiodMigrationScrollbackRetention } from '../scrollback/miod-source-scrollback-retention'
import { createMiodMigrationLeaveBehindView } from './miod-source-leave-behind-view'
import {
  collectMiodMigrationSourceDrafts,
  type MiodMigrationSourceDrafts
} from '../worktrees/miod-source-draft-rename'

type MiodSourceExportRuntime = Pick<
  StoreRuntimeState,
  'state' | 'terminalScrollbackSnapshotStorage' | 'retainedScrollbackRefsByMigrationId'
>

const miodSourceExportContext = Symbol('MiodSourceExportPersistence')

export class MiodSourceExportPersistence {
  readonly [miodSourceExportContext]: MiodSourceExportRuntime

  constructor(runtime: MiodSourceExportRuntime) {
    this[miodSourceExportContext] = runtime
  }

  collectMiodMigrationSourceDormantState(
    source: MiodMigrationManifestSource,
    catalog: MiodMigrationCatalogPayload,
    destinationEnvironmentId?: string
  ): MiodMigrationDormantStatePayload {
    const runtime = this[miodSourceExportContext]
    return collectMiodMigrationSourceDormantState(
      runtime.state,
      source,
      catalog,
      runtime.terminalScrollbackSnapshotStorage,
      destinationEnvironmentId
    ).payload
  }

  /** The export plus what it could not carry, for a move that must refuse rather than drop rows. */
  inspectMiodMigrationSourceDormantState(
    source: MiodMigrationManifestSource,
    catalog: MiodMigrationCatalogPayload,
    destinationEnvironmentId?: string,
    daemonHistoryLeaf?: (tabId: string, leafId: string) => boolean
  ): MiodMigrationSourceDormantInspection {
    const runtime = this[miodSourceExportContext]
    return collectMiodMigrationSourceDormantState(
      runtime.state,
      source,
      catalog,
      runtime.terminalScrollbackSnapshotStorage,
      destinationEnvironmentId,
      daemonHistoryLeaf
    )
  }

  collectMiodMigrationSourceDrafts(manifest: MiodMigrationManifest): MiodMigrationSourceDrafts {
    return collectMiodMigrationSourceDrafts(this[miodSourceExportContext].state, manifest)
  }

  createMiodMigrationDeltaView(moved: MiodMigrationManifest): MiodMigrationDeltaView {
    return createMiodMigrationDeltaView(this[miodSourceExportContext], moved)
  }

  /** Preview "Move anyway" without recording consent. */
  createMiodMigrationLeaveBehindView(targetId: string): MiodMigrationDeltaView {
    return createMiodMigrationLeaveBehindView(this[miodSourceExportContext], targetId)
  }

  inspectMiodMigrationUntransferredDependencies(
    manifest: MiodMigrationManifest
  ): MiodMigrationSourceDependencyCensus {
    const runtime = this[miodSourceExportContext]
    return collectMiodMigrationUntransferredDependencyCensus(
      runtime.state,
      manifest,
      runtime.terminalScrollbackSnapshotStorage
    )
  }

  /** Retain unfinished migrations' snapshots even if their tabs close. */
  syncMiodMigrationScrollbackRetention(pending: readonly MiodMigrationManifest[]): void {
    syncMiodMigrationScrollbackRetention(this[miodSourceExportContext], pending)
  }

  /** Verify snapshot bytes against the signed manifest so changed buffers cannot be transferred. */
  readMiodMigrationSourceSnapshotChunk(
    manifest: MiodMigrationManifest,
    ref: string,
    offset: number
  ): { bytesBase64: string; totalBytes: number; eof: boolean } {
    assertMiodMigrationManifestDigest(manifest)
    const descriptor: MiodMigrationTerminalScrollbackSnapshot | undefined =
      manifest.payload.dormantState?.terminalScrollbackSnapshots?.find((entry) => entry.ref === ref)
    if (!descriptor) {
      throw new Error('miod_migration_source_snapshot_unknown')
    }
    const runtime = this[miodSourceExportContext]
    return readMiodMigrationSourceScrollbackChunk({
      state: runtime.state,
      descriptor,
      retained: [...runtime.retainedScrollbackRefsByMigrationId.values()].some((refs) =>
        refs.has(ref)
      ),
      offset,
      length: MIOD_MIGRATION_SCROLLBACK_CHUNK_BYTES,
      storage: runtime.terminalScrollbackSnapshotStorage
    })
  }
}
