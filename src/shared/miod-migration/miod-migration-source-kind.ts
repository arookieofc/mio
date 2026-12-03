/** Legacy SSH omits source.kind to preserve signed bytes/digests. Other kinds must set kind and omit sshTargetId:
 * older destinations strip unknown fields, then fail parsing instead of importing a non-SSH source as SSH. */
import type {
  MiodMigrationLocalWslManifestSource,
  MiodMigrationManifestSource,
  MiodMigrationSshManifestSource
} from './miod-migration-manifest'
import { MIOD_MIGRATION_LOCAL_WSL_SOURCE_RUNTIME_CAPABILITY } from '../remote-runtime/protocol/miod-runtime-capabilities'

export const MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND = 'ssh-relay' as const

/** Non-SSH kinds and the destination capability that proves a destination parses each one. */
export const MIOD_MIGRATION_SOURCE_KIND_CAPABILITIES = {
  'local-wsl': MIOD_MIGRATION_LOCAL_WSL_SOURCE_RUNTIME_CAPABILITY
} as const

export type MiodMigrationNonSshSourceKind = keyof typeof MIOD_MIGRATION_SOURCE_KIND_CAPABILITIES
export type MiodMigrationSourceKind =
  | typeof MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND
  | MiodMigrationNonSshSourceKind

export const MIOD_MIGRATION_SOURCE_KIND_UNKNOWN = 'miod_migration_source_kind_unknown'

/** A manifest source as it travels: this build may not know every field a newer peer signed. */
export type MiodMigrationWireSource = Readonly<Record<string, unknown>>

export function miodMigrationManifestSourceKind(
  source: MiodMigrationWireSource
): MiodMigrationSourceKind {
  if (source.kind === undefined) {
    return MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND
  }
  // An explicit 'ssh-relay' is refused too: SSH has exactly one encoding, so one digest.
  if (isNonSshSourceKind(source.kind)) {
    return source.kind
  }
  throw new Error(MIOD_MIGRATION_SOURCE_KIND_UNKNOWN)
}

function isNonSshSourceKind(kind: unknown): kind is MiodMigrationNonSshSourceKind {
  return typeof kind === 'string' && Object.hasOwn(MIOD_MIGRATION_SOURCE_KIND_CAPABILITIES, kind)
}

/** The capability a destination must advertise before it may see this source; null for SSH. */
export function requiredMiodMigrationSourceCapability(
  source: MiodMigrationWireSource
): string | null {
  const kind = miodMigrationManifestSourceKind(source)
  return kind === MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND
    ? null
    : MIOD_MIGRATION_SOURCE_KIND_CAPABILITIES[kind]
}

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
