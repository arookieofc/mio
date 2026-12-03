/** Keep source authority until durable destination commit. Verify the fenced export before stage/commit; resolve lost replies by catalog reads and persist journal transitions before returning. Never release a committed destination. */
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
  MiodMigrationBlobChunkResult
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import type {
  MiodMigrationSourceCutover,
  MiodMigrationSourceCutoverPhase
} from '../../../../shared/miod-migration/miod-migration-source-cutover'
import { resolveDurableMiodCatalogMutation } from './miod-catalog-durable-mutation'
import { MIOD_MIGRATION_DESTINATION_UNSUPPORTED } from '../catalog/miod-migration-request'
import { miodMigrationRequestFits } from '../catalog/miod-migration-request-budget'
import { computeMiodMigrationManifestSha256 } from '../../../miod/migration/miod-migration-manifest-digest'
import {
  listMiodMigrationSourceCutovers,
  writeMiodMigrationSourceCutover
} from '../../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'
import type { MiodMigrationSourceCutoverPort } from './miod-migration-source'
import {
  transferMiodMigrationSnapshots,
  type MiodMigrationSnapshotSource
} from '../transfers/miod-migration-snapshot-coordinator'
import {
  exportedMiodMigrationBlobSource,
  transferMiodMigrationBlobs
} from '../transfers/miod-migration-blob-coordinator'
import type { MiodMigrationExportedBlob } from '../../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import type { MiodMigrationPreflightStore } from '../../../ssh/targets/ssh-target-miod-preflight'
import { sshRelayMigrationCutoverPort } from '../../../ssh/migration-source/miod-migration-ssh-relay-source'
import type { SshTargetMiodClaims } from '../../../ssh/targets/ssh-target-miod-claims'

export type MiodMigrationDestinationCatalog = {
  readState: (manifest: MiodMigrationManifest) => Promise<MiodMigrationCatalogState>
  stage: (manifest: MiodMigrationManifest) => Promise<MiodMigrationCatalogState>
  commit: (manifest: MiodMigrationManifest) => Promise<MiodMigrationCatalogState>
  abort: (manifest: MiodMigrationManifest) => Promise<MiodMigrationCatalogAbortResult>
  /** Use identity-only abort when the journal's full manifest cannot fit a request. */
  abortByReference: (
    manifest: MiodMigrationCatalogReference
  ) => Promise<MiodMigrationCatalogReferenceAbortResult>
  stageChunk: (
    request: MiodMigrationSnapshotChunkRequest
  ) => Promise<MiodMigrationSnapshotChunkResult>
  /** Read fresh before blobs are sent: each blob kind needs its own capability. */
  readCapabilities: () => Promise<readonly string[]>
  stageBlobChunk: (request: MiodMigrationBlobChunkRequest) => Promise<MiodMigrationBlobChunkResult>
}

export type MiodMigrationCutoverContext = {
  userDataPath: string
  store: MiodMigrationPreflightStore & MiodMigrationSnapshotSource
  claims: SshTargetMiodClaims
  destination: MiodMigrationDestinationCatalog
  /** Rebuild copied stores for each check so concurrent edits remain visible. */
  freshSource?: () => MiodMigrationPreflightStore
  /** The fenced source; defaults to the relay-era SSH target the journal names. */
  source?: MiodMigrationSourceCutoverPort
  now?: () => Date
}

function cutoverSource(context: MiodMigrationCutoverContext): MiodMigrationSourceCutoverPort {
  return context.source ?? sshRelayMigrationCutoverPort(context)
}

export async function stageMiodMigrationDestination(
  context: MiodMigrationCutoverContext,
  migrationId: string
): Promise<MiodMigrationSourceCutover> {
  let cutover = requireCutover(context.userDataPath, migrationId)
  if (cutover.phase === 'destination-committed' || cutover.phase === 'source-retired') {
    return cutover
  }
  const blobs = assertSourceUnchanged(context, cutover)
  const { destination } = context
  const read = await destination.readState(cutover.manifest)
  const state =
    read.state === 'committed'
      ? await confirmDurableCommit(destination, cutover.manifest)
      : await resolveDurableMiodCatalogMutation(
          () => destination.stage(cutover.manifest),
          () => destination.readState(cutover.manifest),
          (observed) => observed.state !== 'absent'
        )
  cutover = recordObservedState(context, cutover, state)
  if (state.state === 'staged') {
    await transferMiodMigrationSnapshots({
      source: context.store,
      manifest: cutover.manifest,
      state,
      destination: { readState: destination.readState, stageChunk: destination.stageChunk }
    })
    await transferMiodMigrationBlobs({
      source: exportedMiodMigrationBlobSource(blobs),
      manifest: cutover.manifest,
      blobs: blobs.map((blob) => blob.descriptor),
      destination: {
        readCapabilities: destination.readCapabilities,
        readState: destination.readState,
        stageChunk: destination.stageBlobChunk
      }
    })
  }
  return cutover
}

export async function commitMiodMigrationDestination(
  context: MiodMigrationCutoverContext,
  migrationId: string
): Promise<MiodMigrationSourceCutover> {
  const staged = await stageMiodMigrationDestination(context, migrationId)
  if (staged.phase !== 'destination-staged') {
    return staged
  }
  assertSourceUnchanged(context, staged)
  const { destination } = context
  // A lost commit reply may hide success; catalog read decides the next step.
  const state = await resolveDurableMiodCatalogMutation(
    () => destination.commit(staged.manifest),
    () => destination.readState(staged.manifest),
    (observed) => observed.state === 'committed'
  )
  if (state.state !== 'committed') {
    throw new Error(`miod_migration_commit_not_committed:${state.state}`)
  }
  return recordObservedState(context, staged, state)
}

export type MiodMigrationAbortResult =
  | { outcome: 'released'; evidence: 'catalog-absent' | 'destination-unsupported' }
  | { outcome: 'refused'; code: string; reason: string }

/** Release only on proven destination absence; default drops journal/fence, while delta moves retain the fence. */
export async function abortMiodMigrationCutover(
  context: MiodMigrationCutoverContext,
  migrationId: string,
  release: (cutover: MiodMigrationSourceCutover) => Promise<void> = (cutover) =>
    cutoverSource(context).releaseFence(cutover)
): Promise<MiodMigrationAbortResult> {
  const cutover = requireCutover(context.userDataPath, migrationId)
  if (cutover.phase === 'destination-committed' || cutover.phase === 'source-retired') {
    return committedRefusal()
  }
  const { destination } = context
  // Older journals can hold oversized manifests, and rolled-back builds drop unknown fields from newer manifests;
  // identity-only abort must still release them.
  if (
    !miodMigrationRequestFits({ manifest: cutover.manifest }) ||
    !manifestDigestMatches(cutover.manifest)
  ) {
    const aborted = await destination.abortByReference(cutover.manifest)
    if (aborted.state === 'committed') {
      return committedRefusal()
    }
    await release(cutover)
    return { outcome: 'released', evidence: 'catalog-absent' }
  }
  let state: MiodMigrationCatalogState
  try {
    state = await destination.readState(cutover.manifest)
  } catch (error) {
    // Unsupported proves absence only before any stage could have landed.
    if (isDestinationUnsupported(error) && cutover.phase === 'source-fenced') {
      await release(cutover)
      return { outcome: 'released', evidence: 'destination-unsupported' }
    }
    throw error
  }
  if (state.state !== 'committed') {
    state = await abortWithRecovery(destination, cutover.manifest)
  }
  if (state.state === 'committed') {
    recordObservedState(context, cutover, await confirmDurableCommit(destination, cutover.manifest))
    return committedRefusal()
  }
  if (state.state !== 'absent') {
    throw new Error(`miod_migration_abort_not_absent:${state.state}`)
  }
  await release(cutover)
  return { outcome: 'released', evidence: 'catalog-absent' }
}

/** Committed reads may be unflushed memory; require the idempotent commit acknowledgement to prove durability. */
export async function confirmDurableCommit(
  destination: MiodMigrationDestinationCatalog,
  manifest: MiodMigrationManifest
): Promise<MiodMigrationCatalogState> {
  const state = await destination.commit(manifest)
  if (state.state !== 'committed') {
    throw new Error(`miod_migration_commit_not_committed:${state.state}`)
  }
  return state
}

function assertSourceUnchanged(
  context: MiodMigrationCutoverContext,
  cutover: MiodMigrationSourceCutover
): MiodMigrationExportedBlob[] {
  return cutoverSource(context).verifyFence(cutover)
}

/** Persist observed state before returning. */
function recordObservedState(
  context: MiodMigrationCutoverContext,
  cutover: MiodMigrationSourceCutover,
  state: MiodMigrationCatalogState
): MiodMigrationSourceCutover {
  if (state.state === 'absent') {
    throw new Error('miod_migration_destination_catalog_absent')
  }
  if (
    state.migrationId !== cutover.migrationId ||
    state.manifestSha256 !== cutover.manifestSha256
  ) {
    throw new Error('miod_migration_destination_state_mismatch')
  }
  if (
    state.state === 'committed' &&
    (state.receipt.migrationId !== cutover.migrationId ||
      state.receipt.manifestSha256 !== cutover.manifestSha256)
  ) {
    throw new Error('miod_migration_destination_receipt_mismatch')
  }
  const phase: MiodMigrationSourceCutoverPhase =
    state.state === 'committed' ? 'destination-committed' : 'destination-staged'
  if (phase === cutover.phase) {
    return cutover
  }
  if (cutover.phase === 'destination-committed' || cutover.phase === 'source-retired') {
    // Never regress a proven commit.
    return cutover
  }
  const next: MiodMigrationSourceCutover = {
    ...cutover,
    phase,
    updatedAt: (context.now ?? (() => new Date()))().toISOString()
  }
  writeMiodMigrationSourceCutover(context.userDataPath, next)
  return next
}

/** Aborts staging; a failed abort is decided by a re-read, never assumed. */
export async function abortWithRecovery(
  destination: MiodMigrationDestinationCatalog,
  manifest: MiodMigrationManifest
): Promise<MiodMigrationCatalogState> {
  try {
    return await destination.abort(manifest)
  } catch (abortError) {
    try {
      const observed = await destination.readState(manifest)
      if (observed.state === 'committed') {
        return observed
      }
      if (observed.state === 'absent') {
        // Absent reads may predate flush; repeat abort to prove durable absence.
        return await destination.abort(manifest)
      }
    } catch {
      // Keep the original failure and fence while abort remains unverifiable.
    }
    throw abortError
  }
}

function requireCutover(userDataPath: string, migrationId: string): MiodMigrationSourceCutover {
  const cutover = listMiodMigrationSourceCutovers(userDataPath).find(
    (entry) => entry.migrationId === migrationId
  )
  if (!cutover) {
    throw new Error('miod_migration_source_cutover_not_found')
  }
  return cutover
}

function committedRefusal(): MiodMigrationAbortResult {
  return {
    outcome: 'refused',
    code: 'miod_migration_committed_source_cannot_be_released',
    reason: 'This host’s Mio server already holds this migration; it can only move forward.'
  }
}

function manifestDigestMatches(manifest: MiodMigrationManifest): boolean {
  const { manifestSha256, ...unsigned } = manifest
  return computeMiodMigrationManifestSha256(unsigned) === manifestSha256
}

function isDestinationUnsupported(error: unknown): boolean {
  return error instanceof Error && error.message === MIOD_MIGRATION_DESTINATION_UNSUPPORTED
}
