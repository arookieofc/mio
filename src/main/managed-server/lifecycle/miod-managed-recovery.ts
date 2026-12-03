import { redactRuntimeEnvironment } from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { MiodManagedRecoveryResult } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import { recoverInterruptedMiodActivation } from '../activation/miod-activation-recovery'
import { managedMiodSlot, resolveLinkedMiodContext } from './miod-managed-runtime-context'

import { refreshMaintainedMiodPairing } from './miod-maintenance-pairing-refresh'
import type { LifecycleArgs } from './miod-managed-lifecycle'
import { withManagedMiodLifecycle, followLaunchedServerPort } from './miod-managed-lifecycle'

export async function recoverManagedMiodEnvironment(
  userDataPath: string,
  args: LifecycleArgs & { acceptChangedState?: boolean }
): Promise<MiodManagedRecoveryResult> {
  return await withManagedMiodLifecycle(
    userDataPath,
    args.selector,
    async ({ environment, deployment }) => {
      const context = await resolveLinkedMiodContext(environment, deployment, args.signal)
      const result = await recoverInterruptedMiodActivation({
        ...managedMiodSlot(context, deployment.remotePort, args.signal),
        acceptChangedState: args.acceptChangedState === true
      })
      if (result.outcome !== 'recovered') {
        return result
      }
      const updated = result.readiness
        ? await refreshMaintainedMiodPairing(userDataPath, environment.id, result.readiness)
        : environment
      if (result.activeVersion) {
        await followLaunchedServerPort(userDataPath, environment.id)
      }
      return {
        outcome: 'recovered',
        resolution: result.resolution,
        activeVersion: result.activeVersion,
        environment: redactRuntimeEnvironment(updated)
      }
    }
  )
}
