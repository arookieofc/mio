import { parseMiodMigrationSnapshotChunkResult } from '../../../../shared/miod-migration/miod-migration-scrollback'
import type {
  MiodMigrationSnapshotChunkRequest,
  MiodMigrationSnapshotChunkResult
} from '../../../../shared/miod-migration/miod-migration-scrollback'

import {
  findUnsupportedMigrationBlobKind,
  miodMigrationBlobKindUnsupportedBlocker,
  parseMiodMigrationBlobChunkResult
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'

import type {
  MiodMigrationBlobChunkRequest,
  MiodMigrationBlobChunkResult
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'

import { parsePairingCode } from '../../../../shared/remote-runtime/pairing/pairing'
import type { CatalogRequestOptions } from '../catalog/miod-migration-request'
import { sendSupportedMigrationRequest } from '../catalog/miod-migration-request'

export async function stageRemoteMiodMigrationSnapshotChunk(
  pairingCode: string,
  request: MiodMigrationSnapshotChunkRequest,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationSnapshotChunkResult> {
  const pairing = parsePairingCode(pairingCode)
  if (!pairing) {
    throw new Error('miod_migration_pairing_code_invalid')
  }
  const response = await sendSupportedMigrationRequest(
    pairing,
    'miod.migration.stageSnapshotChunk',
    request,
    options
  )
  if (!response.ok) {
    throw new Error(`miod_migration_snapshot_failed:${response.error.message}`)
  }
  return parseMiodMigrationSnapshotChunkResult(response.result, request)
}

export async function stageRemoteMiodMigrationBlobChunk(
  pairingCode: string,
  request: MiodMigrationBlobChunkRequest,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationBlobChunkResult> {
  const pairing = parsePairingCode(pairingCode)
  if (!pairing) {
    throw new Error('miod_migration_pairing_code_invalid')
  }
  const response = await sendSupportedMigrationRequest(
    pairing,
    'miod.migration.stageBlobChunk',
    request,
    options,
    false,
    null,
    // Recheck every request so a downgraded destination cannot stage an unsupported blob kind.
    (capabilities) => {
      const unsupported = findUnsupportedMigrationBlobKind([request.blob], capabilities)
      if (unsupported) {
        throw new Error(miodMigrationBlobKindUnsupportedBlocker(unsupported))
      }
    }
  )
  if (!response.ok) {
    throw new Error(`miod_migration_blob_failed:${response.error.message}`)
  }
  return parseMiodMigrationBlobChunkResult(response.result, request)
}
