/** Expose fenced-source checks/release through the cutover port; conversion owns terminal assessment, export and fence acquisition. */

import type { MiodMigrationSourceCutover } from '../../../../shared/miod-migration/miod-migration-source-cutover'
import type { MiodMigrationExportedBlob } from '../../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'

export type MiodMigrationSourceCutoverPort = {
  /** Before every stage and commit; throws unless the fenced source still matches the journal.
   * Returns the bytes of the blobs its manifest names, which that match proves are the journaled ones. */
  verifyFence: (cutover: MiodMigrationSourceCutover) => MiodMigrationExportedBlob[]
  /** Drops the fence, then the journal; only on proof the destination holds nothing. */
  releaseFence: (cutover: MiodMigrationSourceCutover) => Promise<void>
}
