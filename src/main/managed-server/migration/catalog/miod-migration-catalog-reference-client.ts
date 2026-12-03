import { parseMiodMigrationCatalogReferenceAbortResult } from '../../../../shared/miod-migration/miod-migration-catalog-state'
import type {
  MiodMigrationCatalogReference,
  MiodMigrationCatalogReferenceAbortResult
} from '../../../../shared/miod-migration/miod-migration-manifest'
import { MIOD_MIGRATION_CATALOG_ABORT_BY_REFERENCE_RUNTIME_CAPABILITY } from '../../../../shared/remote-runtime/protocol/miod-runtime-capabilities'
import { parsePairingCode } from '../../../../shared/remote-runtime/pairing/pairing'
import type { RuntimeRpcResponse } from '../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import {
  MIOD_MIGRATION_DESTINATION_UNSUPPORTED,
  sendSupportedMigrationRequest,
  type CatalogRequestOptions
} from './miod-migration-request'

/** Unlike migration-unsupported, this refusal cannot prove no earlier stage exists. */
export const MIOD_MIGRATION_DESTINATION_ABORT_BY_REFERENCE_UNSUPPORTED =
  'miod_migration_destination_abort_by_reference_unsupported:Update Mio on this host to cancel this move.'

/** Abort by manifest identity when the full request cannot fit the sealed frame. */
export async function abortRemoteMiodMigrationCatalogByReference(
  pairingCode: string,
  manifest: MiodMigrationCatalogReference,
  options: CatalogRequestOptions = {}
): Promise<MiodMigrationCatalogReferenceAbortResult> {
  const pairing = parsePairingCode(pairingCode)
  if (!pairing) {
    throw new Error('miod_migration_pairing_code_invalid')
  }
  let supportsReference = false
  let response: RuntimeRpcResponse<unknown>
  try {
    response = await sendSupportedMigrationRequest(
      pairing,
      'miod.migration.abortCatalogByReference',
      { migrationId: manifest.migrationId, manifestSha256: manifest.manifestSha256 },
      options,
      false,
      null,
      (capabilities) => {
        supportsReference = capabilities.includes(
          MIOD_MIGRATION_CATALOG_ABORT_BY_REFERENCE_RUNTIME_CAPABILITY
        )
        if (!supportsReference) {
          throw new Error(MIOD_MIGRATION_DESTINATION_ABORT_BY_REFERENCE_UNSUPPORTED)
        }
      }
    )
  } catch (error) {
    // A missing method on a host that advertised it proves nothing about what it staged.
    if (
      supportsReference &&
      error instanceof Error &&
      error.message === MIOD_MIGRATION_DESTINATION_UNSUPPORTED
    ) {
      throw new Error(MIOD_MIGRATION_DESTINATION_ABORT_BY_REFERENCE_UNSUPPORTED)
    }
    throw error
  }
  if (!response.ok) {
    throw new Error(`miod_migration_abort_failed:${response.error.message}`)
  }
  return parseMiodMigrationCatalogReferenceAbortResult(response.result, manifest)
}
