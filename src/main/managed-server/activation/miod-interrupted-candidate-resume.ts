/** Resume through the original readiness gate before undoing: the candidate may already serve changed state, and stopping it could require operator consent before anything can serve again. */
import type { ServeReadiness } from '../../server/serve-readiness'
import { withActivatedVersion } from './miod-activation-record'
import { writeMiodActivationRecord } from './miod-activation-record-store'
import type { MiodActivateTransaction } from './miod-activation-transaction'
import { writeMiodActivationTransaction } from './miod-activation-transaction-store'
import { withMiodActivationCandidateReady } from './miod-activation-transaction-transitions'
import { MiodActiveReadinessError } from './miod-active-readiness'
import { miodLivenessProvenExited } from '../install/miod-remote-launch'
import {
  MIOD_RECOVERY_CHANGED_STATE_CODE,
  type MiodManagedRefusal
} from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import {
  ensureMiodSlotServing,
  miodSlotDir,
  resolveMiodSlotIdentity,
  slotLiveness
} from './miod-recovery-slot'
import type { MiodIncumbentRecoveryOptions } from './miod-incumbent-recovery'
import { isMiodLaunchFailure } from './miod-launch-failure'

/** Under the held fence, return null (or the candidate's launch failure) for undo; a refusal leaves the host untouched for an operator. */
export async function resumeInterruptedMiodCandidate(
  options: MiodIncumbentRecoveryOptions,
  transaction: MiodActivateTransaction
): Promise<ServeReadiness | MiodManagedRefusal | { launchFailure: Error } | null> {
  const snapshotState = transaction.snapshot.state
  const incumbent = transaction.recordBefore.active
  if (
    transaction.phase !== 'snapshot-captured' ||
    snapshotState === 'pending' ||
    // A serving incumbent holds the port and instance lock; undo keeps it.
    (incumbent !== null &&
      !miodLivenessProvenExited(await slotLiveness(options, miodSlotDir(options, incumbent))))
  ) {
    return null
  }
  const candidate = await resolveMiodSlotIdentity(options, transaction.candidateVersion)
  const candidateLiveness = await slotLiveness(options, candidate.remoteDir)
  // Old journals lack candidate app version, so commit would drop downgrade protection; undo a possibly serving candidate only with consent.
  if (transaction.candidateAppVersion === undefined) {
    if (miodLivenessProvenExited(candidateLiveness) || options.acceptChangedState) {
      return null
    }
    if (candidateLiveness === 'UNKNOWN') {
      throw new Error(`Could not tell whether miod ${transaction.candidateVersion} is running.`)
    }
    return {
      outcome: 'refused',
      verdict: 'live',
      code: MIOD_RECOVERY_CHANGED_STATE_CODE,
      reason:
        `An older Mio left version ${transaction.candidateVersion} running without finishing ` +
        'its update, and did not record which app started it, so it was neither committed nor ' +
        'stopped. Recover to stop it, restore the prelaunch snapshot and restart the previous ' +
        'build; what it changed is discarded.'
    }
  }
  // Undo must rule out an unprovable candidate before starting another slot.
  if (candidateLiveness === 'UNKNOWN') {
    return null
  }
  let readiness: ServeReadiness
  try {
    readiness = await ensureMiodSlotServing(options, candidate)
  } catch (error) {
    // Only candidate evidence permits undo; unanswered hosts retain the fence.
    if (error instanceof MiodActiveReadinessError && error.verdict !== 'unverifiable') {
      // Undo still follows; the failed candidate launch is a failed run all the same.
      return isMiodLaunchFailure(error) ? { launchFailure: error } : null
    }
    throw error
  }
  const now = new Date()
  const recordAfter = withActivatedVersion(
    transaction.recordBefore,
    transaction.candidateVersion,
    snapshotState === 'captured'
      ? {
          dirName: transaction.snapshot.dirName,
          takenBeforeVersion: transaction.candidateVersion,
          readableByVersion: incumbent,
          takenAt: transaction.startedAt
        }
      : null,
    now,
    transaction.candidateAppVersion ?? undefined
  )
  await writeMiodActivationTransaction(
    options,
    withMiodActivationCandidateReady(transaction, recordAfter, now)
  )
  await writeMiodActivationRecord(options, recordAfter)
  return readiness
}
