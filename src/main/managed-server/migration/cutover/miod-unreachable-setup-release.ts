/** Release conversion setups stranded before staging by refused SSH forwarding. Stop any activated slot, unregister, then use undeployed-fence release; source rows remain intact for retry. */
import { listEnvironments } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import { removeManagedMiodEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-managed-miod-store'
import { findMiodMigrationSourceCutoverForTarget } from '../../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'
import { releaseUndeployedMigrationFence } from '../../../ssh/migration-source/miod-migration-source-fence'
import { closeMiodManagedTunnel } from '../../lifecycle/miod-managed-tunnel'
import type { SshTargetMiodClaims } from '../../../ssh/targets/ssh-target-miod-claims'
import { withMiodActivationLock } from '../../activation/miod-activation-lock'
import { withDeactivatedVersionCommitted } from '../../activation/miod-activation-record'
import {
  readMiodActivationRecord,
  writeMiodActivationRecord
} from '../../activation/miod-activation-record-store'
import { managedMiodSlot } from '../../lifecycle/miod-managed-runtime-context'
import { resolveMiodRemoteContext } from '../../install/miod-remote-context'
import { miodStopFreedTheHost } from '../../install/miod-remote-process-control'
import { miodSlotDir, stopMiodSlot } from '../../activation/miod-recovery-slot'

import {
  getSshConnectionManager,
  getSshTargetRegistryStore
} from '../../../ssh/targets/ssh-target-registry'
import { errorMessage } from '../../../../shared/errors/error-message'

export async function releaseUnreachableMiodSetup(args: {
  userDataPath: string
  claims: SshTargetMiodClaims
  targetId: string
  signal?: AbortSignal
}): Promise<void> {
  const cutover = findMiodMigrationSourceCutoverForTarget(args.userDataPath, args.targetId)
  // Staged/committed destinations require their own evidence before release.
  if (cutover?.phase !== 'source-fenced') {
    return
  }
  const environmentId = cutover.destinationEnvironmentId
  await closeMiodManagedTunnel(environmentId).catch(() => undefined)
  await stopStrandedMiod(args.targetId, args.signal).catch((error: unknown) => {
    console.warn(`[miod] Could not stop the unreachable setup's server: ${errorMessage(error)}`)
  })
  const isRegistered = async (id: string): Promise<boolean> =>
    (await listEnvironments(args.userDataPath)).some((entry) => entry.id === id)
  // Unregister first so an interrupted release leaves a recoverable undeployed fence.
  if (await isRegistered(environmentId)) {
    await removeManagedMiodEnvironment(args.userDataPath, environmentId)
  }
  await releaseUndeployedMigrationFence({
    userDataPath: args.userDataPath,
    claims: args.claims,
    targetId: args.targetId,
    isDestinationRegistered: isRegistered,
    signal: args.signal
  })
}

/** Clear active only after proven slot exit; daemon terminals may outlive it. */
async function stopStrandedMiod(targetId: string, signal?: AbortSignal): Promise<void> {
  const target = getSshTargetRegistryStore()?.getTarget(targetId)
  const connectionManager = getSshConnectionManager()
  if (!target || !connectionManager) {
    return
  }
  const context = await resolveMiodRemoteContext(
    target,
    await connectionManager.connect(target),
    signal
  )
  if (!context.activationRecord.active) {
    return
  }
  // Port is irrelevant because this recovery never launches a slot.
  const slot = managedMiodSlot(context, 0, signal)
  await withMiodActivationLock(
    slot,
    async () => {
      const record = await readMiodActivationRecord(slot)
      if (!record.active) {
        return
      }
      const stopped = await stopMiodSlot(slot, miodSlotDir(slot, record.active), false)
      if (miodStopFreedTheHost(stopped)) {
        await writeMiodActivationRecord(slot, withDeactivatedVersionCommitted(record))
      }
    },
    () => undefined
  )
}
