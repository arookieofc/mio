import { miodRemoteBaseDir } from '../install/miod-remote-windows-node'
import { randomUUID } from 'node:crypto'
import type { MiodRollbackOptions, MiodRollbackResult } from '../install/miod-remote-rollback'
import { isUnconfirmedSshCommandTermination } from '../../ssh/remote-exec/remote-exec-command'
import { withRolledBackVersion } from '../activation/miod-activation-record'
import { writeMiodActivationRecord } from '../activation/miod-activation-record-store'
import { launchAndJudgeMiodSlot } from '../activation/miod-candidate-launch-verdict'
import { assessMiodRollback } from './miod-rollback-safety'
import { MIOD_LOG_FILENAME } from '../install/miod-remote-host-support'
import {
  captureMiodStateSnapshotCommand,
  miodRollbackRescueDirName,
  parseMiodSnapshotCapture,
  parseMiodSnapshotPresence,
  parseMiodSnapshotRestore,
  probeMiodStateSnapshotCommand,
  restoreMiodStateSnapshotCommand
} from '../host-state/miod-state-snapshot'
import {
  newestStateMtimeCommand,
  parseNewestStateMtimeSeconds
} from '../host-state/miod-state-newest-mtime'
import { joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'
import type { MiodActivationLockControl } from '../activation/miod-activation-lock'
import {
  rollbackStartingState,
  type MiodRollbackTransaction
} from '../activation/miod-activation-transaction'
import {
  createMiodRollbackTransaction,
  withMiodRollbackPhase,
  withMiodRollbackRescue
} from '../activation/miod-activation-transaction-transitions'
import { writeMiodActivationTransaction } from '../activation/miod-activation-transaction-store'
import { ROLLBACK_STALE_COUNT, rollbackRecountRefusal } from './miod-rollback-admission'
import { runFencedStop } from '../activation/miod-fenced-stop'
import { execMiodRemoteOr, withoutAbortSignal } from '../install/miod-remote-runtime-control'
import { execMiodStateMutationOr } from '../host-state/miod-state-mutation-exec'
import {
  miodSlotDir,
  resolveMiodSlotIdentity,
  type MiodSlotIdentity
} from '../activation/miod-recovery-slot'
import { miodSnapshotPath } from '../activation/miod-incumbent-recovery'
import {
  putTransactionIncumbentBack,
  restoreAfterRejectedCandidate
} from '../activation/miod-transaction-incumbent'
import {
  readMiodRollbackBarrierTarget,
  rollbackBarrierRefusal,
  stopIncumbentBehindTerminalBarrier
} from './miod-rollback-terminal-barrier'
import { withMiodLogTail } from '../install/miod-remote-log-tail'
import { errorMessage } from '../../../shared/errors/error-message'

async function stateWritesSinceActivation(options: MiodRollbackOptions): Promise<boolean | null> {
  const activatedAtSeconds = Math.floor(Date.parse(options.record.activatedAt ?? '') / 1000)
  if (!Number.isFinite(activatedAtSeconds)) {
    return null
  }
  const newest = parseNewestStateMtimeSeconds(
    await execMiodRemoteOr(
      options,
      newestStateMtimeCommand(
        options.host,
        options.userDataDir,
        miodRemoteBaseDir(options.host, options.remoteHome)
      )
    )
  )
  return newest === null ? null : newest >= activatedAtSeconds
}

export async function rollbackMiodLocked(
  options: MiodRollbackOptions,
  lock: MiodActivationLockControl
): Promise<MiodRollbackResult> {
  const now = options.now ?? ((): Date => new Date())
  const snapshot = options.record.snapshot
  const presence = snapshot
    ? parseMiodSnapshotPresence(
        await execMiodRemoteOr(
          options,
          probeMiodStateSnapshotCommand(
            options.host,
            miodSnapshotPath(options, snapshot.dirName),
            miodRemoteBaseDir(options.host, options.remoteHome)
          )
        )
      )
    : 'absent'
  const safety = assessMiodRollback({
    record: options.record,
    snapshotPresent: presence === 'unverifiable' ? null : presence === 'present',
    census: options.census,
    targetDaemonProtocol: options.targetDaemonProtocol,
    stateWritesSinceActivation: await stateWritesSinceActivation(options)
  })
  if (safety.safety === 'unsafe') {
    return { outcome: 'refused', code: safety.code, reason: safety.reason }
  }
  if (!snapshot || !options.record.active) {
    return {
      outcome: 'refused',
      code: 'miod_rollback_no_active',
      reason: 'No miod version is active on this host, so there is nothing to roll back from.'
    }
  }
  let incumbent: MiodSlotIdentity
  try {
    incumbent = await resolveMiodSlotIdentity(options, options.record.active)
  } catch (error) {
    if (isUnconfirmedSshCommandTermination(error)) {
      throw error
    }
    return {
      outcome: 'refused',
      code: 'miod_rollback_active_identity_unverifiable',
      reason: `The active miod identity could not be verified: ${errorMessage(error)} Nothing was changed.`
    }
  }

  const barrierTarget = await readMiodRollbackBarrierTarget(options, incumbent.version)
  if (barrierTarget.state === 'refused') {
    return { outcome: 'refused', code: barrierTarget.code, reason: barrierTarget.reason }
  }
  const startedAt = now()
  let transaction: MiodRollbackTransaction = createMiodRollbackTransaction({
    transactionId: randomUUID(),
    incumbentVersion: incumbent.version,
    targetVersion: safety.target,
    recordBefore: options.record,
    recordAfter: withRolledBackVersion(options.record, startedAt),
    rescueDirName: miodRollbackRescueDirName(incumbent.version, startedAt.getTime()),
    now: startedAt
  })
  const fenced = await runFencedStop({
    recountCensus: options.recountCensus,
    releaseIncumbentAdmission: options.releaseIncumbentAdmission,
    now: () => now().getTime(),
    refuse: rollbackRecountRefusal,
    prepare: () => writeMiodActivationTransaction(options, transaction),
    stale: () => ROLLBACK_STALE_COUNT,
    stop: async () => {
      lock.retainOnError()
      // Cancellation after mutation could strand a stopped host; finish or recover instead.
      options = withoutAbortSignal(options)
      // Pre-lock census can go stale; the fenced stop supplies the terminal-safety proof.
      return stopIncumbentBehindTerminalBarrier(
        options,
        transaction.transactionId,
        barrierTarget.context
      )
    },
    // Withdrawn stops leave the incumbent serving and needing admission reopened.
    stopMayHaveBeenSent: (barrier) => barrier.state !== 'withdrawn'
  })
  if ('refused' in fenced) {
    return fenced.refused
  }
  const blocked = rollbackBarrierRefusal(fenced.stopped)
  if (blocked) {
    if (blocked.retainFence) {
      lock.retain()
    }
    const recovered = blocked.restartIncumbent
      ? ` ${await putIncumbentBack(options, lock, transaction, incumbent)}`
      : ''
    return { outcome: blocked.outcome, code: blocked.code, reason: blocked.reason + recovered }
  }
  transaction = withMiodRollbackPhase(transaction, 'incumbent-stopped', now())
  await writeMiodActivationTransaction(options, transaction)

  const rescue = parseMiodSnapshotCapture(
    await execMiodStateMutationOr(
      options,
      captureMiodStateSnapshotCommand(
        options.host,
        options.userDataDir,
        miodSnapshotPath(options, transaction.rescue.dirName),
        miodRemoteBaseDir(options.host, options.remoteHome)
      )
    )
  )
  if (rescue === 'failed') {
    const recovered = await putIncumbentBack(options, lock, transaction, incumbent)
    return {
      outcome: 'failed',
      code: 'miod_rollback_rescue_snapshot_failed',
      reason:
        'The current state could not be preserved in a rescue snapshot, so the data root was ' +
        `not replaced. ${recovered}`
    }
  }
  transaction = withMiodRollbackRescue(transaction, rescue, now())
  await writeMiodActivationTransaction(options, transaction)

  // Restore before launching: older builds must never load newer state.
  const restored = parseMiodSnapshotRestore(
    await execMiodStateMutationOr(
      options,
      restoreMiodStateSnapshotCommand(
        options.host,
        options.userDataDir,
        miodSnapshotPath(options, snapshot.dirName),
        miodRemoteBaseDir(options.host, options.remoteHome)
      )
    )
  )
  if (restored !== 'restored') {
    const recovered = await putIncumbentBack(options, lock, transaction, incumbent)
    return {
      outcome: 'failed',
      code: 'miod_rollback_restore_failed',
      reason: `The pre-activation snapshot could not be restored (${restored}). ${recovered}`
    }
  }
  transaction = withMiodRollbackPhase(transaction, 'rollback-state-restored', now())
  await writeMiodActivationTransaction(options, transaction)

  const targetDir = miodSlotDir(options, safety.target)
  const { verdict, launchError } = await launchAndJudgeMiodSlot(options, {
    remoteInstallDir: targetDir,
    fullVersion: safety.target,
    buildHash: options.targetBuildHash
  })
  if (verdict.decision === 'reject') {
    const reason =
      launchError === undefined
        ? verdict.reason
        : `It failed while starting: ${errorMessage(launchError)}`
    const recovered = await restoreAfterRejectedCandidate(options, lock, {
      launchedDir: targetDir,
      launchedVersion: safety.target,
      transactionStartedAt: transaction.startedAt,
      incumbent,
      restoreState: rescueVerdict(transaction),
      launchedFromState: rollbackStartingState(transaction)
    })
    return {
      outcome: 'failed',
      code: launchError === undefined ? verdict.code : 'miod_rollback_target_launch_failed',
      reason: await withMiodLogTail(
        options,
        targetDir,
        `The rollback target ${safety.target} did not come up healthy: ${reason} ${recovered} ` +
          `Its stderr is at ${joinRemotePath(options.host, targetDir, MIOD_LOG_FILENAME)}.`
      )
    }
  }

  // Until target readiness is proven, active must still identify the recoverable incumbent.
  transaction = withMiodRollbackPhase(transaction, 'target-ready', now())
  await writeMiodActivationTransaction(options, transaction)
  await writeMiodActivationRecord(options, transaction.recordAfter)
  return {
    outcome: 'rolled-back',
    target: safety.target,
    discarded: safety.safety === 'lossy' ? safety.discards : [],
    verdict
  }
}

type RestoreState = Parameters<typeof putTransactionIncumbentBack>[2]['restoreState']

function rescueVerdict(transaction: MiodRollbackTransaction): RestoreState {
  return transaction.rescue.state === 'pending' ? null : transaction.rescue
}

async function putIncumbentBack(
  options: MiodRollbackOptions,
  lock: MiodActivationLockControl,
  transaction: MiodRollbackTransaction,
  incumbent: MiodSlotIdentity
): Promise<string> {
  const failure = await putTransactionIncumbentBack(options, lock, {
    transactionStartedAt: transaction.startedAt,
    launchedVersion: null,
    incumbent,
    restoreState: rescueVerdict(transaction)
  })
  return failure ?? `miod ${incumbent.version} was restored and is serving again.`
}
