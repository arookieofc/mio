/** Finished automation runs travel as one blob; the signed manifest carries only its digest, so run
 * history never bounds the manifest. Format changes require a new capability. */
import type { AutomationRun } from '../automations/history/automation-run'
import type { MiodMigrationBlobDescriptor } from './miod-migration-blob-transfer'
import {
  serializeMiodMigrationValue,
  type MiodMigrationAutomationRunHistoryRef,
  type MiodMigrationManifest
} from './miod-migration-manifest'
import { parseMiodMigrationCatalogPayload } from './miod-migration-manifest-validation'
import { requiredRecord } from './miod-migration-dormant-value-validation'

const MIOD_MIGRATION_AUTOMATION_RUN_HISTORY_VERSION = 1

/** Canonical, so a re-export of an unchanged source reproduces the journaled digest. */
export function serializeMiodMigrationAutomationRunHistory(runs: readonly AutomationRun[]): string {
  return serializeMiodMigrationValue({
    version: MIOD_MIGRATION_AUTOMATION_RUN_HISTORY_VERSION,
    runs
  })
}

export function miodMigrationAutomationRunHistoryBlob(
  ref: MiodMigrationAutomationRunHistoryRef
): MiodMigrationBlobDescriptor {
  return { blobKind: 'automation-run-history', key: 'migration', ...ref }
}

/** Blobs the manifest itself names; its commit is refused until they are staged. */
export function miodMigrationManifestBlobs(
  manifest: Pick<MiodMigrationManifest, 'payload'>
): MiodMigrationBlobDescriptor[] {
  const ref = manifest.payload.dormantState?.automationRunHistory
  return ref ? [miodMigrationAutomationRunHistoryBlob(ref)] : []
}

/** The manifest with its runs inline, validated against its own catalog as inline runs would be. */
export function withMiodMigrationAutomationRunHistory<
  T extends Pick<MiodMigrationManifest, 'payload'>
>(manifest: T, text: string): T {
  let document: unknown
  try {
    document = JSON.parse(text)
  } catch {
    throw new Error('miod_migration_automation_run_history_invalid')
  }
  const record = requiredRecord(document, 'miod_migration_automation_run_history_invalid')
  if (record.version !== MIOD_MIGRATION_AUTOMATION_RUN_HISTORY_VERSION) {
    throw new Error('miod_migration_automation_run_history_version_unsupported')
  }
  const { automationRunHistory: _ref, ...dormantState } = manifest.payload.dormantState ?? {}
  return {
    ...manifest,
    payload: parseMiodMigrationCatalogPayload({
      ...manifest.payload,
      dormantState: { ...dormantState, automationRuns: record.runs }
    })
  }
}
