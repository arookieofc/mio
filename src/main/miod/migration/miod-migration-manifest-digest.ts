import { createHash } from 'node:crypto'
import {
  miodMigrationManifestHashInput,
  serializeMiodMigrationValue,
  type MiodMigrationManifest
} from '../../../shared/miod-migration/miod-migration-manifest'

export function computeMiodMigrationManifestSha256(
  manifest: Omit<MiodMigrationManifest, 'manifestSha256'>
): string {
  return createHash('sha256').update(miodMigrationManifestHashInput(manifest)).digest('hex')
}

/** Hash the received manifest: unknown fields from newer peers are part of its signature. */
export function assertMiodMigrationManifestDigest(manifest: unknown): void {
  if (typeof manifest !== 'object' || manifest === null || Array.isArray(manifest)) {
    throw new Error('miod_migration_manifest_invalid')
  }
  const unsigned = Object.fromEntries(
    Object.entries(manifest).filter(([key]) => key !== 'manifestSha256')
  )
  const digest = createHash('sha256').update(serializeMiodMigrationValue(unsigned)).digest('hex')
  if (!('manifestSha256' in manifest) || digest !== manifest.manifestSha256) {
    throw new Error('miod_migration_manifest_digest_mismatch')
  }
}
