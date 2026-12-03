// Commit receipts remain authoritative indefinitely; abandoned stages expire.
import { MAX_MIOD_MIGRATION_IMPORT_RECEIPTS } from '../../../../shared/miod-migration/miod-migration-manifest-validation'
import type {
  MiodMigrationImportReceipt,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'
import { MAX_MIOD_MIGRATION_EVICTED_RECEIPTS } from '../../../../shared/miod-migration/miod-migration-evicted-receipts'
import type { PersistedState } from '../../../../shared/mio-profiles/persisted-state-types'
import type { StoreRuntimeState } from '../../loading-store/store-runtime-state'
import {
  miodMigrationStagingKey,
  type MiodMigrationRequestIdentity
} from '../blob-transfer/miod-migration-staged-file'

// Allow a week for clients that went offline mid-move.
export const MIOD_MIGRATION_STAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000

export function findMiodMigrationImportReceipt(
  state: PersistedState,
  manifest: MiodMigrationManifest
): MiodMigrationImportReceipt | undefined {
  const receipt = state.miodMigrationImportReceipts?.find(
    (entry) => entry.migrationId === manifest.migrationId
  )
  if (receipt) {
    return receipt
  }
  const evicted = state.miodMigrationEvictedReceipts?.find(
    (entry) => entry.migrationId === manifest.migrationId
  )
  // Rebuild the remaining receipt fields from the manifest.
  return evicted
    ? {
        version: manifest.version,
        migrationId: evicted.migrationId,
        manifestSha256: evicted.manifestSha256,
        source: structuredClone(manifest.source),
        importedAt: evicted.importedAt,
        repositoryIds: manifest.payload.repositories.map((repo) => repo.id),
        projectGroupIds: manifest.payload.projectGroups.map((group) => group.id),
        folderWorkspaceIds: manifest.payload.folderWorkspaces.map((workspace) => workspace.id)
      }
    : undefined
}

/** Compact evicted receipts without losing proof of commit. */
export function recordMiodMigrationImportReceipt(
  state: PersistedState,
  receipt: MiodMigrationImportReceipt
): void {
  const receipts = [...(state.miodMigrationImportReceipts ?? []), receipt]
  const overflow = receipts.length - MAX_MIOD_MIGRATION_IMPORT_RECEIPTS
  if (overflow > 0) {
    state.miodMigrationEvictedReceipts = [
      ...(state.miodMigrationEvictedReceipts ?? []),
      ...receipts.slice(0, overflow).map(({ migrationId, manifestSha256, importedAt }) => ({
        migrationId,
        manifestSha256,
        importedAt
      }))
    ].slice(-MAX_MIOD_MIGRATION_EVICTED_RECEIPTS)
  }
  state.miodMigrationImportReceipts = receipts.slice(-MAX_MIOD_MIGRATION_IMPORT_RECEIPTS)
}

export function isLiveMiodMigrationStage(stagedAt: string, now: number): boolean {
  return now - Date.parse(stagedAt) < MIOD_MIGRATION_STAGE_TTL_MS
}

export function expireMiodMigrationStages(state: PersistedState, now: number): boolean {
  const staged = state.miodMigrationStagedCatalogs ?? []
  const live = staged.filter((entry) => isLiveMiodMigrationStage(entry.stagedAt, now))
  if (live.length === staged.length) {
    return false
  }
  state.miodMigrationStagedCatalogs = live
  return true
}

export type MiodMigrationCommitGenerationRuntime = Pick<
  StoreRuntimeState,
  'writeGeneration' | 'lastDurableWriteGeneration' | 'miodMigrationCommitWriteGenerations'
>

/** Call right after the commit's `scheduleSave`; `generationBefore` is read just before it. */
export function recordMiodMigrationCommitWriteGeneration(
  runtime: MiodMigrationCommitGenerationRuntime,
  migration: MiodMigrationRequestIdentity,
  generationBefore: number
): void {
  // Suppressed saves never advance generation; only a disk-loaded receipt can prove durability.
  runtime.miodMigrationCommitWriteGenerations.set(
    miodMigrationStagingKey(migration),
    runtime.writeGeneration > generationBefore ? runtime.writeGeneration : Number.POSITIVE_INFINITY
  )
}

/** Require disk durability before consuming blobs a restart might need to retry. */
export function isMiodMigrationCommitDurable(
  runtime: MiodMigrationCommitGenerationRuntime,
  migration: MiodMigrationRequestIdentity
): boolean {
  const key = miodMigrationStagingKey(migration)
  const required = runtime.miodMigrationCommitWriteGenerations.get(key)
  if (required === undefined) {
    return true
  }
  if (runtime.lastDurableWriteGeneration < required) {
    return false
  }
  runtime.miodMigrationCommitWriteGenerations.delete(key)
  return true
}
