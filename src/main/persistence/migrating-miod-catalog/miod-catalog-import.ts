import { MAX_MIOD_MIGRATION_STAGED_CATALOGS } from '../../../shared/miod-migration/miod-migration-staged-catalog-validation'
import { MIOD_CATALOG_COMMIT_DOMAINS } from './catalog-commit/miod-catalog-commit-domains'
import { MIOD_MIGRATION_MANIFEST_VERSION } from '../../../shared/miod-migration/miod-migration-manifest-validation'
import type {
  MiodMigrationCatalogAbortResult,
  MiodMigrationCatalogReference,
  MiodMigrationCatalogReferenceAbortResult,
  MiodMigrationCatalogState,
  MiodMigrationImportReceipt,
  MiodMigrationManifest
} from '../../../shared/miod-migration/miod-migration-manifest'
import type {
  MiodMigrationSnapshotChunkRequest,
  MiodMigrationSnapshotChunkResult
} from '../../../shared/miod-migration/miod-migration-scrollback'
import type {
  MiodMigrationBlobChunkRequest,
  MiodMigrationBlobChunkResult,
  MiodMigrationBlobDescriptor
} from '../../../shared/miod-migration/miod-migration-blob-transfer'
import type { RepoLifecycleOperations } from '../loading-store/project-catalog/repo-lifecycle-operations'
import type { StoreRuntimeState } from '../loading-store/store-runtime-state'

import { scheduleSave } from '../loading-store/profile-writing/write-scheduling'
import type { WriteSchedulingOperations } from '../loading-store/profile-writing/write-scheduling'
import {
  applyPreparedMiodMigrationCatalog,
  assertMiodMigrationReceiptMatchesManifest,
  assertSameMiodMigrationManifest,
  prepareMiodMigrationCatalog,
  type PreparedMiodMigrationCatalog
} from './catalog-commit/miod-catalog-records'
import {
  expireMiodMigrationStages,
  findMiodMigrationImportReceipt,
  isLiveMiodMigrationStage,
  recordMiodMigrationCommitWriteGeneration,
  recordMiodMigrationImportReceipt,
  type MiodMigrationCommitGenerationRuntime
} from './catalog-commit/miod-catalog-receipt-ledger'
import {
  abortMiodMigrationSnapshots,
  assertMiodMigrationSnapshotsReady,
  commitMiodMigrationSnapshots,
  inspectMiodMigrationSnapshotUploads,
  pruneMiodMigrationSnapshotStaging,
  stageMiodMigrationSnapshotChunk
} from './terminal-history/miod-scrollback-snapshot-transfer'
import {
  abortMiodMigrationBlobs,
  assertMiodMigrationBlobSetMatches,
  assertMiodMigrationBlobsReady,
  commitMiodMigrationBlobs,
  inspectMiodMigrationBlobUploads,
  pruneMiodMigrationBlobStaging,
  stageMiodMigrationBlobChunk
} from './blob-transfer/miod-migration-blob-staging'
import { withStagedAutomationRunHistory } from './catalog-commit/miod-staged-automation-run-history'
import { assertMiodMigrationBlobContentsValid } from './blob-transfer/miod-migration-blob-installers'
import {
  abortMiodMigrationCatalogByReference,
  committedMigrations,
  stagedManifests
} from './catalog-commit/miod-catalog-reference-abort'

type MiodCatalogImportRuntime = MiodMigrationCommitGenerationRuntime &
  Pick<StoreRuntimeState, 'state' | 'terminalScrollbackSnapshotStorage' | 'miodMigrationBlobRoot'>

const miodCatalogImportContext = Symbol('MiodCatalogImportPersistence')
type MiodCatalogImportContext = {
  runtime: MiodCatalogImportRuntime
  repos: RepoLifecycleOperations
  scheduling: WriteSchedulingOperations
}

// Manifests arrive parsed; the RPC boundary verified the digest over the bytes as sent.

export class MiodCatalogImportPersistence {
  readonly [miodCatalogImportContext]: MiodCatalogImportContext

  constructor(
    runtime: MiodCatalogImportRuntime,
    repos: RepoLifecycleOperations,
    scheduling: WriteSchedulingOperations
  ) {
    this[miodCatalogImportContext] = { runtime, repos, scheduling }
  }

  stageMiodMigrationCatalog(
    manifest: MiodMigrationManifest,
    options: { now?: () => Date } = {}
  ): MiodMigrationCatalogState {
    const context = this[miodCatalogImportContext]
    const now = options.now ?? (() => new Date())
    if (expireMiodMigrationStages(context.runtime.state, now().getTime())) {
      scheduleSave(context.scheduling, ['miodMigrationStagedCatalogs'])
    }
    pruneMiodMigrationSnapshotStaging(
      stagedManifests(context.runtime.state),
      context.runtime.terminalScrollbackSnapshotStorage
    )
    pruneMiodMigrationBlobStaging(
      stagedManifests(context.runtime.state),
      committedMigrations(context.runtime.state),
      context.runtime.miodMigrationBlobRoot
    )
    const current = migrationCatalogState(context.runtime, manifest)
    if (current.state === 'committed') {
      return current
    }
    prepareMiodMigrationCatalog(manifest, context.runtime.state)
    if (current.state === 'staged') {
      return current
    }
    const staged = context.runtime.state.miodMigrationStagedCatalogs ?? []
    if (staged.length >= MAX_MIOD_MIGRATION_STAGED_CATALOGS) {
      throw new Error('miod_migration_staging_capacity_exceeded')
    }
    const stagedAt = now().toISOString()
    context.runtime.state.miodMigrationStagedCatalogs = [
      ...staged,
      {
        version: MIOD_MIGRATION_MANIFEST_VERSION,
        manifest: structuredClone(manifest),
        stagedAt
      }
    ]
    scheduleSave(context.scheduling, ['miodMigrationStagedCatalogs'])
    return stagedCatalogState(manifest, stagedAt, context.runtime)
  }

  stageMiodMigrationSnapshotChunk(
    request: MiodMigrationSnapshotChunkRequest
  ): MiodMigrationSnapshotChunkResult {
    const context = this[miodCatalogImportContext]
    return stageMiodMigrationSnapshotChunk({
      stagedManifest:
        stagedManifests(context.runtime.state).find(
          (manifest) => manifest.migrationId === request.migrationId
        ) ?? null,
      storage: context.runtime.terminalScrollbackSnapshotStorage,
      request
    })
  }

  stageMiodMigrationBlobChunk(
    request: MiodMigrationBlobChunkRequest
  ): MiodMigrationBlobChunkResult {
    const context = this[miodCatalogImportContext]
    return stageMiodMigrationBlobChunk({
      stagedManifest:
        stagedManifests(context.runtime.state).find(
          (manifest) => manifest.migrationId === request.migrationId
        ) ?? null,
      root: context.runtime.miodMigrationBlobRoot,
      request
    })
  }

  /** Omitted expectedBlobs preserves older senders' commit behavior. */
  commitStagedMiodMigrationCatalog(
    manifest: MiodMigrationManifest,
    options: { now?: () => Date; expectedBlobs?: readonly MiodMigrationBlobDescriptor[] } = {}
  ): MiodMigrationCatalogState {
    const context = this[miodCatalogImportContext]
    const current = migrationCatalogState(context.runtime, manifest)
    if (current.state === 'committed') {
      return current
    }
    if (current.state !== 'staged') {
      throw new Error('miod_migration_catalog_not_staged')
    }
    const blobRoot = context.runtime.miodMigrationBlobRoot
    assertMiodMigrationSnapshotsReady(manifest, context.runtime.terminalScrollbackSnapshotStorage)
    if (options.expectedBlobs) {
      assertMiodMigrationBlobSetMatches(manifest, blobRoot, options.expectedBlobs)
    }
    assertMiodMigrationBlobsReady(manifest, blobRoot)
    assertMiodMigrationBlobContentsValid(manifest, blobRoot)
    const prepared = prepareMiodMigrationCatalog(
      withStagedAutomationRunHistory(manifest, blobRoot),
      context.runtime.state
    )
    commitMiodMigrationSnapshots(manifest, context.runtime.terminalScrollbackSnapshotStorage)
    commitMiodMigrationBlobs(manifest, blobRoot)
    const receipt = commitPreparedCatalog(context, manifest, prepared, options.now)
    const generationBefore = context.runtime.writeGeneration
    scheduleSave(context.scheduling, MIOD_CATALOG_COMMIT_DOMAINS)
    recordMiodMigrationCommitWriteGeneration(context.runtime, manifest, generationBefore)
    return committedCatalogState(receipt)
  }

  abortStagedMiodMigrationCatalog(
    manifest: MiodMigrationManifest
  ): MiodMigrationCatalogAbortResult {
    const context = this[miodCatalogImportContext]
    const current = migrationCatalogState(context.runtime, manifest)
    if (current.state === 'committed' || current.state === 'absent') {
      return { ...current, aborted: false }
    }
    // Staged rows are dormant and unreferenced outside this stage.
    context.runtime.state.miodMigrationStagedCatalogs = (
      context.runtime.state.miodMigrationStagedCatalogs ?? []
    ).filter((entry) => entry.manifest.migrationId !== manifest.migrationId)
    abortMiodMigrationSnapshots(manifest, context.runtime.terminalScrollbackSnapshotStorage)
    abortMiodMigrationBlobs(manifest, context.runtime.miodMigrationBlobRoot)
    scheduleSave(context.scheduling, ['miodMigrationStagedCatalogs'])
    return { ...absentCatalogState(manifest), aborted: true }
  }

  /** Use the stored manifest when the source cannot send one. */
  abortStagedMiodMigrationCatalogByReference(
    reference: MiodMigrationCatalogReference
  ): MiodMigrationCatalogReferenceAbortResult {
    return abortMiodMigrationCatalogByReference(
      this[miodCatalogImportContext].runtime.state,
      reference,
      (manifest) => this.abortStagedMiodMigrationCatalog(manifest)
    )
  }

  getMiodMigrationCatalogState(manifest: MiodMigrationManifest): MiodMigrationCatalogState {
    const context = this[miodCatalogImportContext]
    return migrationCatalogState(context.runtime, manifest)
  }

  hasStagedMiodMigrationCatalog(now: number = Date.now()): boolean {
    return (this[miodCatalogImportContext].runtime.state.miodMigrationStagedCatalogs ?? []).some(
      (entry) => isLiveMiodMigrationStage(entry.stagedAt, now)
    )
  }
}

function commitPreparedCatalog(
  context: MiodCatalogImportContext,
  manifest: MiodMigrationManifest,
  prepared: PreparedMiodMigrationCatalog,
  now?: () => Date
): MiodMigrationImportReceipt {
  applyPreparedMiodMigrationCatalog(prepared, context.runtime.state, context.repos)
  const receipt: MiodMigrationImportReceipt = {
    version: MIOD_MIGRATION_MANIFEST_VERSION,
    migrationId: manifest.migrationId,
    manifestSha256: manifest.manifestSha256,
    source: structuredClone(manifest.source),
    importedAt: (now ?? (() => new Date()))().toISOString(),
    repositoryIds: prepared.repositories.map((repo) => repo.id),
    projectGroupIds: prepared.projectGroups.map((group) => group.id),
    folderWorkspaceIds: prepared.folderWorkspaces.map((workspace) => workspace.id)
  }
  context.runtime.state.miodMigrationStagedCatalogs = (
    context.runtime.state.miodMigrationStagedCatalogs ?? []
  ).filter((entry) => entry.manifest.migrationId !== manifest.migrationId)
  recordMiodMigrationImportReceipt(context.runtime.state, receipt)
  return receipt
}

function migrationCatalogState(
  runtime: MiodCatalogImportRuntime,
  manifest: MiodMigrationManifest
): MiodMigrationCatalogState {
  const { state } = runtime
  const receipt = findMiodMigrationImportReceipt(state, manifest)
  if (receipt) {
    assertCommittedReceipt(receipt, manifest)
    return committedCatalogState(receipt)
  }
  const staged = state.miodMigrationStagedCatalogs?.find(
    (entry) => entry.manifest.migrationId === manifest.migrationId
  )
  if (!staged) {
    return absentCatalogState(manifest)
  }
  assertSameMiodMigrationManifest(staged.manifest, manifest)
  return stagedCatalogState(manifest, staged.stagedAt, runtime)
}

// A committed receipt stays authoritative even after live rows and snapshots change.
function assertCommittedReceipt(
  receipt: MiodMigrationImportReceipt,
  manifest: MiodMigrationManifest
): void {
  if (receipt.manifestSha256 !== manifest.manifestSha256) {
    throw new Error('miod_migration_id_reused_with_different_manifest')
  }
  assertMiodMigrationReceiptMatchesManifest(receipt, manifest)
}

function absentCatalogState(manifest: MiodMigrationManifest): MiodMigrationCatalogState {
  return {
    state: 'absent',
    migrationId: manifest.migrationId,
    manifestSha256: manifest.manifestSha256
  }
}

function stagedCatalogState(
  manifest: MiodMigrationManifest,
  stagedAt: string,
  runtime: MiodCatalogImportRuntime
): MiodMigrationCatalogState {
  const snapshotUploads = inspectMiodMigrationSnapshotUploads(
    manifest,
    runtime.terminalScrollbackSnapshotStorage
  )
  // Omit absent uploads to preserve older hosts' response shape.
  const blobUploads = inspectMiodMigrationBlobUploads(manifest, runtime.miodMigrationBlobRoot)
  return {
    state: 'staged',
    migrationId: manifest.migrationId,
    manifestSha256: manifest.manifestSha256,
    stagedAt,
    ...(snapshotUploads ? { snapshotUploads } : {}),
    ...(blobUploads ? { blobUploads } : {})
  }
}

function committedCatalogState(receipt: MiodMigrationImportReceipt): MiodMigrationCatalogState {
  return {
    state: 'committed',
    migrationId: receipt.migrationId,
    manifestSha256: receipt.manifestSha256,
    receipt: structuredClone(receipt)
  }
}
