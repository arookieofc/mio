import type { MiodMigrationStagedCatalog } from './miod-migration-manifest'
import {
  MIOD_MIGRATION_MANIFEST_VERSION,
  parseMiodMigrationManifest
} from './miod-migration-manifest-validation'
import { isRecord } from './miod-migration-manifest-fields'

export const MAX_MIOD_MIGRATION_STAGED_CATALOGS = 4

export function normalizeMiodMigrationStagedCatalogs(value: unknown): MiodMigrationStagedCatalog[] {
  if (!Array.isArray(value)) {
    return []
  }
  const staged: MiodMigrationStagedCatalog[] = []
  const seen = new Set<string>()
  for (let index = value.length - 1; index >= 0; index--) {
    try {
      const entry = parseStagedCatalog(value[index])
      if (!seen.has(entry.manifest.migrationId)) {
        seen.add(entry.manifest.migrationId)
        staged.push(entry)
        if (staged.length === MAX_MIOD_MIGRATION_STAGED_CATALOGS) {
          break
        }
      }
    } catch {
      // Invalid staging cannot prove fencing; drop it fail-closed.
    }
  }
  // Keep the migration journal runnable in the documented Node 18 rollback slot.
  return staged.reduceRight<MiodMigrationStagedCatalog[]>((reversed, entry) => {
    reversed.push(entry)
    return reversed
  }, [])
}

function parseStagedCatalog(value: unknown): MiodMigrationStagedCatalog {
  if (!isRecord(value) || value.version !== MIOD_MIGRATION_MANIFEST_VERSION) {
    throw new Error('miod_migration_staged_catalog_invalid')
  }
  const stagedAt = typeof value.stagedAt === 'string' ? value.stagedAt : ''
  if (!Number.isFinite(Date.parse(stagedAt))) {
    throw new Error('miod_migration_staged_at_invalid')
  }
  return {
    version: MIOD_MIGRATION_MANIFEST_VERSION,
    manifest: parseMiodMigrationManifest(value.manifest),
    stagedAt
  }
}
