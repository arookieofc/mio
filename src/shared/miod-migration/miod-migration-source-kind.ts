/** Legacy SSH omits source.kind to preserve signed bytes/digests. Other kinds must set kind and omit sshTargetId:
 * older destinations strip unknown fields, then fail parsing instead of importing a non-SSH source as SSH. */
import type {
  MiodMigrationLocalWslManifestSource,
  MiodMigrationManifestSource,
  MiodMigrationSshManifestSource
} from './miod-migration-manifest'

export function isMiodMigrationLocalWslSource(
  source: MiodMigrationManifestSource
): source is MiodMigrationLocalWslManifestSource {
  return 'kind' in source && source.kind === 'local-wsl'
}

/** For the SSH conversion's own steps: a WSL manifest reaching them is a bug, never a fallback. */
export function requireMiodMigrationSshSource(
  source: MiodMigrationManifestSource
): MiodMigrationSshManifestSource {
  if (isMiodMigrationLocalWslSource(source)) {
    throw new Error('miod_migration_source_not_ssh')
  }
  return source
}
