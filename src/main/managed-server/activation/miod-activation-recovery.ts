// Reconcile interrupted transactions to the recorded slot and state; retain the fence whenever ownership remains unproven.
import type { ServeReadiness } from '../../server/serve-readiness'
import {
  planMiodTransactionRecovery,
  type MiodActivationTransaction
} from './miod-activation-transaction'
import { readMiodActivationTransaction } from './miod-activation-transaction-store'
import { readMiodActivationRecord, writeMiodActivationRecord } from './miod-activation-record-store'
import {
  miodActivationFenceExists,
  withStaleMiodActivationRecoveryLock
} from './miod-activation-lock'
import { RemoteInstallLockBusyError } from '../install/remote-install-lock'
import { ensureMiodSlotServing, resolveMiodSlotIdentity } from './miod-recovery-slot'
import { reconcileMiodDecommission } from '../lifecycle/miod-decommission-recovery'
import { recoverMiodIncumbent, type MiodIncumbentRecoveryOptions } from './miod-incumbent-recovery'
import type { MiodManagedRefusal } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import { resumeInterruptedMiodCandidate } from './miod-interrupted-candidate-resume'
import { errorMessage } from '../../../shared/errors/error-message'
import { isMiodLaunchFailure } from './miod-launch-failure'

export type MiodActivationRecoveryResult =
  | { outcome: 'none' }
  | { outcome: 'pending'; code: string; reason: string }
  | {
      outcome: 'recovered'
      resolution: 'committed' | 'restored-incumbent'
      activeVersion: string | null
      readiness: ServeReadiness | null
    }
  /** A launch failure behind an unverifiable refusal still ended a run. */
  | (MiodManagedRefusal & { launchFailure?: Error })

type MiodActivationRecoveryOptions = MiodIncumbentRecoveryOptions

export const MIOD_RECOVERY_UNVERIFIABLE_CODE = 'miod_recovery_unverifiable'

/** Both pre-fence answers, read moments ago on this connect; they only skip the same two reads. */
export type MiodActivationIdlePreRead = { transactionAbsent: boolean; fenceOpen: boolean }

export async function recoverInterruptedMiodActivation(
  options: MiodActivationRecoveryOptions,
  preRead?: MiodActivationIdlePreRead
): Promise<MiodActivationRecoveryResult> {
  if (preRead?.transactionAbsent && preRead.fenceOpen) {
    return { outcome: 'none' }
  }
  try {
    if (
      !(await readMiodActivationTransaction(options)) &&
      !(await miodActivationFenceExists(options))
    ) {
      return { outcome: 'none' }
    }
    return await withStaleMiodActivationRecoveryLock(options, async (lock) => {
      const transaction = await readMiodActivationTransaction(options)
      if (!transaction) {
        // Interrupted release can remove the journal before the fence; finishing release is enough.
        return { outcome: 'none' }
      }
      const result = await reconcileMiodTransaction(options, transaction)
      if (result.outcome !== 'recovered') {
        lock.retain()
      }
      return result
    })
  } catch (error) {
    if (error instanceof RemoteInstallLockBusyError) {
      return {
        outcome: 'pending',
        code: 'miod_recovery_transaction_still_fresh',
        reason:
          'The activation fence is held by a run that may still be working. Retry after the ' +
          'install lock recovery window.'
      }
    }
    return {
      outcome: 'refused',
      verdict: 'unverifiable',
      code: MIOD_RECOVERY_UNVERIFIABLE_CODE,
      reason:
        `The interrupted activation could not be reconciled safely: ${errorMessage(error)} ` +
        'The host remains fenced.',
      ...(isMiodLaunchFailure(error) ? { launchFailure: error } : {})
    }
  }
}

/** Requires a held fence; unverifiable steps throw to preserve it. */
async function reconcileMiodTransaction(
  options: MiodActivationRecoveryOptions,
  transaction: MiodActivationTransaction
): Promise<MiodActivationRecoveryResult> {
  const plan = planMiodTransactionRecovery(transaction, await readMiodActivationRecord(options))
  if (plan.action === 'refuse') {
    return { outcome: 'refused', verdict: 'unverifiable', code: plan.code, reason: plan.reason }
  }
  if (
    plan.action === 'confirm-decommissioned' ||
    plan.action === 'resume-stop' ||
    plan.action === 'keep-serving'
  ) {
    return reconcileMiodDecommission(options, plan)
  }
  if (plan.action === 'finish-commit') {
    await writeMiodActivationRecord(options, plan.record)
  }
  if (plan.action === 'stabilize-committed' || plan.action === 'finish-commit') {
    const activeVersion = plan.action === 'finish-commit' ? plan.record.active : plan.activeVersion
    if (!activeVersion) {
      throw new Error('The committed activation record has no active version.')
    }
    const identity = await resolveMiodSlotIdentity(options, activeVersion)
    return {
      outcome: 'recovered',
      resolution: 'committed',
      activeVersion,
      readiness: await ensureMiodSlotServing(options, identity)
    }
  }
  let launchFailure: Error | undefined
  if (transaction.operation === 'activate' && plan.launchedVersion) {
    const readiness = await resumeInterruptedMiodCandidate(options, transaction)
    if (readiness && 'outcome' in readiness) {
      return readiness
    }
    if (readiness && 'launchFailure' in readiness) {
      launchFailure = readiness.launchFailure
    } else if (readiness) {
      return {
        outcome: 'recovered',
        resolution: 'committed',
        activeVersion: transaction.candidateVersion,
        readiness
      }
    }
  }
  const recovery = await recoverMiodIncumbent(options, {
    transactionStartedAt: transaction.startedAt,
    launchedVersion: plan.launchedVersion,
    incumbent: plan.activeVersion
      ? await resolveMiodSlotIdentity(options, plan.activeVersion)
      : null,
    restoreState: plan.restoreState,
    launchedFromState: plan.launchedFromState
  })
  return recovery.outcome === 'refused'
    ? { ...recovery, ...(launchFailure ? { launchFailure } : {}) }
    : {
        outcome: 'recovered',
        resolution: 'restored-incumbent',
        activeVersion: plan.activeVersion,
        readiness: recovery.readiness
      }
}
