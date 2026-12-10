import {
  isRetainedMiodMigrationSourceCutover,
  type MiodMigrationSourceCutover
} from '../../../shared/miod-migration/miod-migration-source-cutover'

import { listMiodMigrationSourceCutovers } from '../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'

type MiodManagedPendingMigration = {
  migrationId: string
  environmentId: string
  name: string
  sshTargetId: string
  phase: MiodMigrationSourceCutover['phase']
  startedAt: string
}

/** Unreadable journals must not look like absent migrations. */
export function listPendingManagedMiodMigrations(
  userDataPath: string
): MiodManagedPendingMigration[] {
  return (
    listMiodMigrationSourceCutovers(userDataPath)
      // Committed/retained journals preserve downgrade recovery, not pending migration work.
      .filter(
        (cutover) =>
          cutover.phase !== 'source-retired' && !isRetainedMiodMigrationSourceCutover(cutover)
      )
      .map((cutover) => ({
        migrationId: cutover.migrationId,
        environmentId: cutover.destinationEnvironmentId,
        name: cutover.destinationName,
        sshTargetId: cutover.sshTargetId,
        phase: cutover.phase,
        startedAt: cutover.startedAt
      }))
  )
}

export function findIncompleteManagedMiodMigration(
  userDataPath: string,
  environmentId: string
): MiodManagedPendingMigration | null {
  return (
    listPendingManagedMiodMigrations(userDataPath).find(
      (migration) => migration.environmentId === environmentId
    ) ?? null
  )
}
