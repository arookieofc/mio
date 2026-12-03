import { createHash } from 'node:crypto'

import {
  type MiodMigrationBlobDescriptor,
  sameMiodMigrationBlob
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import {
  MAX_MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_BYTES,
  MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_KEY,
  MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_VERSION,
  parseMiodMigrationTerminalRestoreHintsDocument,
  type MiodMigrationTerminalRestoreHint
} from '../../../../shared/miod-migration/miod-migration-terminal-restore-hints'
import type { MiodMigrationBlobSource } from '../../../managed-server/migration/transfers/miod-migration-blob-coordinator'

export type WslMoveRestoreHintsBlob = {
  descriptor: MiodMigrationBlobDescriptor
  bytes: Buffer
  source: MiodMigrationBlobSource
}

/** Omit the blob when there are no hints. */
export function buildWslMoveRestoreHintsBlob(
  hints: readonly MiodMigrationTerminalRestoreHint[]
): WslMoveRestoreHintsBlob | null {
  if (hints.length === 0) {
    return null
  }
  // Validate before staging so malformed hints fail while the source still owns the move.
  const document = parseMiodMigrationTerminalRestoreHintsDocument({
    version: MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_VERSION,
    hints: hints.map((hint) => ({ paneKey: hint.paneKey, cwd: hint.cwd }))
  })
  const bytes = Buffer.from(JSON.stringify(document), 'utf8')
  if (bytes.length > MAX_MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_BYTES) {
    throw new Error('miod_migration_terminal_restore_hints_too_large')
  }
  const descriptor: MiodMigrationBlobDescriptor = {
    blobKind: 'terminal-restore-hints',
    key: MIOD_MIGRATION_TERMINAL_RESTORE_HINTS_KEY,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    byteLength: bytes.length
  }
  return {
    descriptor,
    bytes,
    source: {
      readChunk: async (requested, offset, maxBytes) => {
        if (!sameMiodMigrationBlob(requested, descriptor)) {
          throw new Error(`miod_migration_source_blob_changed:${requested.blobKind}`)
        }
        return bytes.subarray(offset, offset + maxBytes)
      }
    }
  }
}
