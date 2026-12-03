import {
  miodMigrationAutomationRunHistoryBlob,
  withMiodMigrationAutomationRunHistory
} from '../../../../shared/miod-migration/miod-migration-automation-run-history'
import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import { readMiodMigrationBlob } from '../blob-transfer/miod-migration-blob-staging'

/** The manifest signs the history's digest, so its rows import with the catalog or not at all. */
export function withStagedAutomationRunHistory(
  manifest: MiodMigrationManifest,
  blobRoot: string
): MiodMigrationManifest {
  const ref = manifest.payload.dormantState?.automationRunHistory
  if (!ref) {
    return manifest
  }
  const descriptor = miodMigrationAutomationRunHistoryBlob(ref)
  return withMiodMigrationAutomationRunHistory(
    manifest,
    readMiodMigrationBlob(manifest, blobRoot, descriptor).toString('utf8')
  )
}
