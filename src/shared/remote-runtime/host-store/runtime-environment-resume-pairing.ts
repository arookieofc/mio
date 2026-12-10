import type * as core from './runtime-environment-resume-pairing-operations'
import { environmentStoreOperation } from './runtime-environment-store-operation'
import { replaceEnvironmentPairing } from './runtime-environment-store'
import type { KnownRuntimeEnvironment } from '../host-catalog/runtime-environments'

export type ResumePairingRefreshOutcome = {
  environment: KnownRuntimeEnvironment
  reusedPairing: boolean
  endpointChanged: boolean
  repairFromFreshOffer: () => Promise<KnownRuntimeEnvironment>
}

const refreshPairing = environmentStoreOperation('refreshEnvironmentFromResumePairingCode')

export async function refreshEnvironmentFromResumePairingCode(
  ...args: Parameters<typeof core.refreshEnvironmentFromResumePairingCode>
): Promise<ResumePairingRefreshOutcome> {
  const { repair, ...outcome } = await refreshPairing(...args)
  return {
    ...outcome,
    repairFromFreshOffer: () =>
      repair
        ? replaceEnvironmentPairing(args[0], outcome.environment.id, repair.offer, {
            now: repair.now,
            connectionDependency: repair.connectionDependency
          })
        : Promise.resolve(outcome.environment)
  }
}
