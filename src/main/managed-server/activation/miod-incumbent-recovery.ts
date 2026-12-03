/** Restore changed state only after proven slot exit and operator consent: a launched RPC server may have created terminals the stopped host cannot census, making the snapshot stale. Use the same rule for failure and crash recovery. */
import { execMiodStateMutation } from '../host-state/miod-state-mutation-exec'
import { miodRemoteBaseDir } from '../install/miod-remote-windows-node'
import type { ServeReadiness } from '../../server/serve-readiness'
import { RELAY_REMOTE_DIR } from '../install/remote-install-root'
import { MIOD_STATE_SNAPSHOT_DIR } from './miod-activation-record'
import type { MiodSnapshotVerdict } from './miod-activation-transaction'
import {
  clearMiodStateSnapshotMembersCommand,
  compareMiodStateSnapshotCommand,
  miodSnapshotIsUnchanged,
  parseMiodSnapshotRestore,
  restoreMiodStateSnapshotCommand
} from '../host-state/miod-state-snapshot'
import { execMiodRemote } from '../install/miod-remote-runtime-control'
import {
  ensureMiodSlotServing,
  launchMiodSlot,
  quiesceInterruptedMiodSlot,
  type MiodSlotIdentity,
  type MiodSlotOptions
} from './miod-recovery-slot'
import { joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'
import { MIOD_RECOVERY_CHANGED_STATE_CODE } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'

export type MiodIncumbentRecoveryOptions = MiodSlotOptions & {
  /** The operator accepted restoring the snapshot over state a launched build changed. */
  acceptChangedState?: boolean
}

type MiodIncumbentRecovery =
  | { outcome: 'restored'; readiness: ServeReadiness | null }
  | { outcome: 'refused'; verdict: 'live' | 'unverifiable'; code: string; reason: string }

export function miodSnapshotPath(options: MiodSlotOptions, dirName: string): string {
  return joinRemotePath(
    options.host,
    options.remoteHome,
    RELAY_REMOTE_DIR,
    MIOD_STATE_SNAPSHOT_DIR,
    dirName
  )
}

/** Unverifiable steps throw so the caller retains the fence. */
export async function recoverMiodIncumbent(
  options: MiodIncumbentRecoveryOptions,
  input: {
    transactionStartedAt: string
    launchedVersion: string | null
    incumbent: MiodSlotIdentity | null
    restoreState: MiodSnapshotVerdict | null
    /** Rollback may restore a different snapshot from the launched slot's starting state. */
    launchedFromState?: MiodSnapshotVerdict | null
    /** This run itself proved both slots exited, so no fresh liveness probe is needed. */
    slotsProvenExited?: boolean
  }
): Promise<MiodIncumbentRecovery> {
  const quiescence =
    input.slotsProvenExited || !input.restoreState
      ? 'exited'
      : await quiesceInterruptedMiodSlot(options, input.launchedVersion, input.incumbent)
  // With no incumbent there is no older reader to protect; the record names nothing to serve.
  if (quiescence === 'exited' && input.restoreState && input.incumbent) {
    const decision = input.launchedVersion
      ? await decideChangedStateRestore(options, input.launchedFromState ?? input.restoreState)
      : 'restore'
    if (decision !== 'restore' && decision !== 'unchanged') {
      return decision
    }
    // A launched slot that left its starting state untouched still sits on a root to replace.
    if (decision === 'restore' || input.launchedFromState) {
      await restoreState(options, input.restoreState)
    }
  }
  if (!input.incumbent) {
    return { outcome: 'restored', readiness: null }
  }
  return {
    outcome: 'restored',
    readiness: input.slotsProvenExited
      ? await launchMiodSlot(options, input.incumbent)
      : await ensureMiodSlotServing(options, input.incumbent)
  }
}

async function decideChangedStateRestore(
  options: MiodIncumbentRecoveryOptions,
  state: MiodSnapshotVerdict
): Promise<'unchanged' | 'restore' | Extract<MiodIncumbentRecovery, { outcome: 'refused' }>> {
  if (state.state === 'captured') {
    const snapshotDir = miodSnapshotPath(options, state.dirName)
    // A lost read-only comparison can conservatively mean changed.
    const comparison = await execMiodRemote(
      options,
      compareMiodStateSnapshotCommand(
        options.host,
        options.userDataDir,
        snapshotDir,
        miodRemoteBaseDir(options.host, options.remoteHome)
      )
    ).catch(() => '')
    if (miodSnapshotIsUnchanged(comparison)) {
      return 'unchanged'
    }
  }
  if (options.acceptChangedState) {
    return 'restore'
  }
  const retained =
    state.state === 'captured' ? ` at ${miodSnapshotPath(options, state.dirName)}` : ''
  return {
    outcome: 'refused',
    verdict: 'unverifiable',
    code: MIOD_RECOVERY_CHANGED_STATE_CODE,
    reason:
      'The launched build is stopped, but it changed profile state (or the change could not be ' +
      'checked), so the previous build was not restarted against it and this host serves ' +
      'nothing. Recover to restore the prelaunch snapshot' +
      `${retained} and restart the previous build; terminals the launched build started keep ` +
      'running but drop out of the restored state.'
  }
}

async function restoreState(options: MiodSlotOptions, state: MiodSnapshotVerdict): Promise<void> {
  if (state.state === 'pending') {
    throw new Error('The interrupted transaction has no durable snapshot verdict.')
  }
  const command =
    state.state === 'captured'
      ? restoreMiodStateSnapshotCommand(
          options.host,
          options.userDataDir,
          miodSnapshotPath(options, state.dirName),
          miodRemoteBaseDir(options.host, options.remoteHome)
        )
      : clearMiodStateSnapshotMembersCommand(
          options.host,
          options.userDataDir,
          miodRemoteBaseDir(options.host, options.remoteHome)
        )
  const restored = parseMiodSnapshotRestore(await execMiodStateMutation(options, command))
  if (restored !== 'restored') {
    throw new Error(`The prelaunch state could not be restored (${restored}).`)
  }
}
