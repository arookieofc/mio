import type { MiodManagedRuntimeStatus } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import { runTargetLifecycle } from '../../ipc/ssh/ssh-target-lifecycle-queue'
import type { MiodActivationTransaction } from '../activation/miod-activation-transaction'
import { readMiodActivationTransaction } from '../activation/miod-activation-transaction-store'
import {
  requireManagedMiodEnvironment,
  resolveLinkedMiodContext
} from './miod-managed-runtime-context'
import { currentManagedMiodUpdateDeferral } from './miod-managed-update-deferrals'
import { findIncompleteManagedMiodMigration } from './miod-managed-migration-status'
import { collectManagedTerminalCensus } from './miod-terminal-census-client'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { bundledManagedMiodVersion } from './miod-managed-auto-update'
import { availableManagedMiodUpdate } from './miod-managed-update-decision'

/** Read host records without repairing them. */
export async function getManagedMiodRuntimeStatus(
  userDataPath: string,
  selector: string,
  signal?: AbortSignal
): Promise<MiodManagedRuntimeStatus> {
  const { environment, deployment } = await requireManagedMiodEnvironment(userDataPath, selector)
  const { status, record, serverTarget } = await runTargetLifecycle(
    deployment.sshTargetId,
    async () => {
      const context = await resolveLinkedMiodContext(environment, deployment, signal)
      const record = context.activationRecord
      const transaction = await readMiodActivationTransaction({
        conn: context.connection,
        host: context.host,
        remoteHome: context.remoteHome,
        signal
      })
      const status: MiodManagedRuntimeStatus = {
        environmentId: environment.id,
        sshTargetId: context.target.id,
        activeVersion: record.active,
        activeAppVersion: record.active ? (record.activeAppVersion ?? null) : null,
        previousVersion: record.previous,
        activatedAt: record.activatedAt,
        rollbackAvailable: Boolean(record.previous && record.snapshot),
        recovery: transaction ? managedRecoveryStatus(transaction) : null,
        terminals: await collectManagedTerminalCensus(userDataPath, environment, record),
        migration: migrationStatus(userDataPath, environment.id),
        deferredUpdate: currentManagedMiodUpdateDeferral(environment.id, record)
      }
      return { status, record, serverTarget: context.serverTarget }
    }
  )
  // Outside the host queue: hashing the local template must not hold up host actions.
  // A local template fault hides only the offer, never the host's status.
  const candidateVersion = await bundledManagedMiodVersion(serverTarget).catch(() => null)
  return {
    ...status,
    availableUpdate: availableManagedMiodUpdate({
      record,
      candidateVersion,
      appVersion: getAppEnvironment().getVersion(),
      deferredCandidateVersion: status.deferredUpdate?.candidateVersion ?? null
    })
  }
}

function managedRecoveryStatus(
  transaction: MiodActivationTransaction
): NonNullable<MiodManagedRuntimeStatus['recovery']> {
  switch (transaction.operation) {
    case 'activate':
      return {
        operation: transaction.operation,
        phase: transaction.phase,
        version: transaction.candidateVersion,
        startedAt: transaction.startedAt
      }
    case 'rollback':
      return {
        operation: transaction.operation,
        phase: transaction.phase,
        version: transaction.targetVersion,
        startedAt: transaction.startedAt
      }
    case 'decommission':
      return {
        operation: transaction.operation,
        phase: transaction.phase,
        version: transaction.activeVersion,
        startedAt: transaction.startedAt
      }
  }
}

function migrationStatus(
  userDataPath: string,
  environmentId: string
): MiodManagedRuntimeStatus['migration'] {
  const migration = findIncompleteManagedMiodMigration(userDataPath, environmentId)
  return migration
    ? { migrationId: migration.migrationId, phase: migration.phase, startedAt: migration.startedAt }
    : null
}
