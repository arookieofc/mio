/** Expose fenced-source checks/release through the cutover port; conversion owns terminal assessment, export and fence acquisition. */
import type { MiodMigrationSourceKind } from '../../../../shared/miod-migration/miod-migration-source-kind'
import type {
  MiodMigrationCatalogPayload,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'
import type { MiodMigrationSourceCutover } from '../../../../shared/miod-migration/miod-migration-source-cutover'
import type {
  MiodMigrationExportedBlob,
  MiodMigrationManifestExportOptions
} from '../../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import type {
  MiodMigrationFenceResult,
  MiodMigrationFenceState
} from '../../../ssh/migration-source/miod-migration-source-fence'
import type { MiodMigrationTerminalVerdict } from '../../../ssh/migration-source/miod-migration-terminal-gate'

export type MiodMigrationSourceCutoverPort = {
  /** Before every stage and commit; throws unless the fenced source still matches the journal.
   * Returns the bytes of the blobs its manifest names, which that match proves are the journaled ones. */
  verifyFence: (cutover: MiodMigrationSourceCutover) => MiodMigrationExportedBlob[]
  /** Drops the fence, then the journal; only on proof the destination holds nothing. */
  releaseFence: (cutover: MiodMigrationSourceCutover) => Promise<void>
}

type MiodMigrationFenceAcquireArgs = {
  destinationEnvironmentId: string
  destinationName: string
  terminalProof: MiodMigrationTerminalVerdict
  now?: () => Date
  signal?: AbortSignal
}

export type MiodMigrationSource = MiodMigrationSourceCutoverPort & {
  readonly kind: MiodMigrationSourceKind
  readonly journalKey: string
  collectCatalog: () => MiodMigrationCatalogPayload
  /** Rewrite paths before signing; export must not mutate source. */
  exportManifest: (options?: MiodMigrationManifestExportOptions) => MiodMigrationManifest
  /** Before the fence. Loss of contact is `unverifiable`, never `exited`. */
  assessTerminals: () => Promise<MiodMigrationTerminalVerdict>
  retireProvenExitedTerminals: (proof: MiodMigrationTerminalVerdict) => void
  /** Throws when the journal cannot be read: an unreadable record keeps the source fenced. */
  resolveFence: () => MiodMigrationFenceState
  /** Journal, then fence, then flush, then the terminal re-check under the fence. */
  acquireFence: (args: MiodMigrationFenceAcquireArgs) => Promise<MiodMigrationFenceResult>
}
