import type { MiodActivationLockControl } from './miod-activation-lock'
import type { MiodSnapshotVerdict } from './miod-activation-transaction'
import { miodStopFreedTheHost } from '../install/miod-remote-process-control'
import { withoutAbortSignal } from '../install/miod-remote-runtime-control'
import {
  launchMiodSlot,
  stopMiodSlot,
  MIOD_SLOT_STOP_WAIT_SECONDS,
  type MiodSlotIdentity,
  type MiodSlotOptions
} from './miod-recovery-slot'
import { recoverMiodIncumbent } from './miod-incumbent-recovery'
import { errorMessage } from '../../../shared/errors/error-message'

/** Return null on proven exit; otherwise retain the fence when a delivered stop may still change the host. */
export async function stopTransactionIncumbent(
  options: MiodSlotOptions,
  incumbent: MiodSlotIdentity,
  lock: MiodActivationLockControl
): Promise<{ reason: string; stopMayBeUnderway: boolean } | null> {
  const stopped = await stopMiodSlot(options, incumbent.remoteDir, false)
  if (miodStopFreedTheHost(stopped)) {
    return null
  }
  // Only a stop that may have been delivered can still change the host; otherwise nothing happened.
  const stopMayBeUnderway = stopped === 'still-running' || stopped === 'unconfirmed'
  if (stopMayBeUnderway) {
    lock.retain()
  }
  return {
    reason:
      `Could not verify that miod ${incumbent.version} exited within ` +
      `${MIOD_SLOT_STOP_WAIT_SECONDS}s (${stopped}).`,
    stopMayBeUnderway
  }
}

export async function restartAfterSnapshotFailure(
  options: MiodSlotOptions,
  incumbent: MiodSlotIdentity,
  lock: MiodActivationLockControl
): Promise<string> {
  try {
    await launchMiodSlot(withoutAbortSignal(options), incumbent)
    lock.recovered()
    return `miod ${incumbent.version} was restarted and is serving again.`
  } catch (error) {
    lock.retain()
    return `restarting miod ${incumbent.version} failed: ${errorMessage(error)} This host requires recovery.`
  }
}

/** Restore changed state and incumbent only after both slots prove exit; refusal retains the fence. */
export async function putTransactionIncumbentBack(
  options: MiodSlotOptions,
  lock: MiodActivationLockControl,
  input: {
    transactionStartedAt: string
    launchedVersion: string | null
    incumbent: MiodSlotIdentity | null
    restoreState: MiodSnapshotVerdict | null
    launchedFromState?: MiodSnapshotVerdict | null
  }
): Promise<string | null> {
  try {
    const recovery = await recoverMiodIncumbent(withoutAbortSignal(options), {
      ...input,
      slotsProvenExited: true
    })
    if (recovery.outcome === 'refused') {
      lock.retain()
      return recovery.reason
    }
    lock.recovered()
    return null
  } catch (error) {
    lock.retain()
    return `Restoring the previous version failed: ${errorMessage(error)} This host requires recovery.`
  }
}

/** Stop the rejected candidate before safely restoring incumbent state. */
export async function restoreAfterRejectedCandidate(
  options: MiodSlotOptions,
  lock: MiodActivationLockControl,
  input: {
    launchedDir: string
    launchedVersion: string
    transactionStartedAt: string
    incumbent: MiodSlotIdentity | null
    restoreState: MiodSnapshotVerdict | null
    launchedFromState?: MiodSnapshotVerdict | null
  }
): Promise<string> {
  const { launchedDir, ...restore } = input
  const stopped = await stopMiodSlot(withoutAbortSignal(options), launchedDir, true).catch(
    (error: unknown) => `unverifiable: ${errorMessage(error)}`
  )
  if (stopped !== 'stopped' && stopped !== 'already-exited') {
    lock.retain()
    return (
      `miod ${input.launchedVersion} could not be confirmed stopped (${stopped}), so nothing ` +
      'was restored over state it may still own. This host requires recovery.'
    )
  }
  const failure = await putTransactionIncumbentBack(options, lock, restore)
  return (
    failure ??
    (input.incumbent
      ? `miod ${input.incumbent.version} was restarted and is serving again.`
      : 'No previous version was active, so this host is now serving nothing.')
  )
}
