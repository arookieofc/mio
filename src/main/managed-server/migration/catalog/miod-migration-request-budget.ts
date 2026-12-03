import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import {
  REMOTE_RUNTIME_MAX_INBOUND_REQUEST_JSON_BYTES,
  REMOTE_RUNTIME_REQUEST_ENVELOPE_RESERVE_BYTES
} from '../../../../shared/remote-runtime/remote-runtime-memory-limits'
import { describeOversizedMiodMigrationPayload } from './miod-migration-payload-capacity'

/** The largest catalog-request params that still fit the host's sealed inbound frame. */
export const MIOD_MIGRATION_REQUEST_PARAMS_BUDGET_BYTES =
  REMOTE_RUNTIME_MAX_INBOUND_REQUEST_JSON_BYTES - REMOTE_RUNTIME_REQUEST_ENVELOPE_RESERVE_BYTES

/** Reject oversized manifest requests before fencing: stage/state/full abort would all exceed the sealed frame and close its socket. */
export function assertMiodMigrationRequestFits(params: { manifest: MiodMigrationManifest }): void {
  if (!miodMigrationRequestFits(params)) {
    throw new Error(
      describeOversizedMiodMigrationPayload(
        params.manifest.payload,
        MIOD_MIGRATION_REQUEST_PARAMS_BUDGET_BYTES
      )
    )
  }
}

export function miodMigrationRequestFits(params: { manifest: MiodMigrationManifest }): boolean {
  return (
    Buffer.byteLength(JSON.stringify(params), 'utf8') <= MIOD_MIGRATION_REQUEST_PARAMS_BUDGET_BYTES
  )
}
