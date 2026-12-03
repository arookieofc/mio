import {
  redactRuntimeEnvironment,
  type KnownRuntimeEnvironment
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'

import type { MiodManagedRollbackResult } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import { probeActiveMiodReadiness } from '../activation/miod-active-readiness'
import { CURRENT_MIOD_DAEMON_PROTOCOL } from '../activation/miod-daemon-protocol-crossing'
import {
  managedMiodInstallDir,
  managedMiodSlot,
  resolveLinkedMiodContext
} from './miod-managed-runtime-context'

import { readRemoteMiodBuildHash } from '../install/miod-remote-build-hash'
import { rollbackMiod } from '../install/miod-remote-rollback'
import { collectManagedTerminalCensus } from './miod-terminal-census-client'
import { updateTerminalCounts } from '../activation/miod-fenced-stop'
import { findIncompleteManagedMiodMigration } from './miod-managed-migration-status'
import { latestMiodMigrationInto } from '../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-rollback-mark'
import { refreshMaintainedMiodPairing } from './miod-maintenance-pairing-refresh'

import {
  type LifecycleArgs,
  withManagedMiodLifecycle,
  followLaunchedServerPort
} from './miod-managed-lifecycle'

export async function rollbackManagedMiodEnvironment(
  userDataPath: string,
  args: LifecycleArgs
): Promise<MiodManagedRollbackResult> {
  return await withManagedMiodLifecycle(
    userDataPath,
    args.selector,
    async ({ environment, deployment }) => {
      const context = await resolveLinkedMiodContext(environment, deployment, args.signal)
      const record = context.activationRecord
      const target = record.previous
      if (!target) {
        return {
          outcome: 'refused',
          code: 'miod_rollback_no_target',
          reason: 'This server has no previous version to roll back to.'
        }
      }
      const crossing = migrationRollbackRefusal(userDataPath, environment, record.activatedAt)
      if (crossing) {
        return crossing
      }
      const slot = managedMiodSlot(context, deployment.remotePort, args.signal)
      const targetDir = managedMiodInstallDir(context, target)
      const targetBuildHash = await readRemoteMiodBuildHash(slot, targetDir)
      const { countFirst, ...recount } = updateTerminalCounts((options) =>
        collectManagedTerminalCensus(userDataPath, environment, record, undefined, options)
      )
      // Recount under lock before rollback stop; this initial census closes no admission.
      const census = await countFirst()
      // Require idle because this client cannot prove the older build's daemon protocol attaches to live terminals.
      if (census.liveSessions !== 0) {
        return {
          outcome: 'refused',
          code:
            census.liveSessions === null
              ? 'miod_rollback_census_unavailable'
              : 'miod_rollback_terminals_running',
          reason:
            census.liveSessions === null
              ? 'The server did not answer how many terminals it runs. Retry when it answers.'
              : 'Close the terminals running on this server before rolling it back.'
        }
      }
      const result = await rollbackMiod({
        ...slot,
        record,
        census,
        ...recount,
        targetBuildHash,
        targetDaemonProtocol: CURRENT_MIOD_DAEMON_PROTOCOL
      })
      if (result.outcome !== 'rolled-back') {
        return result
      }
      const readiness = await probeActiveMiodReadiness(
        { ...slot, remoteInstallDir: targetDir },
        { buildHash: targetBuildHash, fullVersion: result.target }
      )
      const updated = await refreshMaintainedMiodPairing(userDataPath, environment.id, readiness)
      await followLaunchedServerPort(userDataPath, environment.id)
      return {
        outcome: 'rolled-back',
        environment: redactRuntimeEnvironment(updated),
        activeVersion: result.target,
        discarded: result.discarded
      }
    }
  )
}

/** A post-activation migration is absent from the rollback snapshot; restoring it would discard imported state. */
function migrationRollbackRefusal(
  userDataPath: string,
  environment: KnownRuntimeEnvironment,
  activatedAt: string | null
): MiodManagedRollbackResult | null {
  if (findIncompleteManagedMiodMigration(userDataPath, environment.id)) {
    return {
      outcome: 'refused',
      code: 'miod_rollback_migration_in_progress',
      reason: 'A migration into this server is still running. Finish it before rolling back.'
    }
  }
  const migratedAt = latestMiodMigrationInto(userDataPath, environment)
  if (migratedAt && (activatedAt === null || Date.parse(activatedAt) < Date.parse(migratedAt))) {
    return {
      outcome: 'refused',
      code: 'miod_rollback_crosses_migration',
      reason:
        "The previous version's state predates the projects migrated onto this server; " +
        'rolling back would lose them. Deploy forward instead.'
    }
  }
  return null
}
