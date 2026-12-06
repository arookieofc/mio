import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import {
  configureRemoteRuntimeE2EEV2HostLatch,
  remoteRuntimeE2EEV2HostLatchStore
} from '../../../../shared/remote-runtime/e2ee/node/remote-runtime-e2ee-v2-host-latch'
import { desktopChatCreationHistory } from '../../../runtime/client/navigation/desktop-chat-creation-history'
import { RelayedPhoneServers } from '../../../runtime/mobile-desktop-relay/relayed-phone-servers'

/** Per-environment files that outlive the saved record otherwise; failures must not undo the removal. */
export async function forgetEnvironmentMetadata(
  userDataPath: string,
  environmentId: string
): Promise<void> {
  try {
    await new RelayedPhoneServers(userDataPath).set(environmentId, false)
  } catch (error) {
    console.warn('[runtime-environments] Could not forget relayed phones:', error)
  }
  try {
    await desktopChatCreationHistory(userDataPath).removeEnvironment(environmentId)
  } catch (error) {
    console.warn('[runtime-environments] Could not forget chat creation history:', error)
  }
}

/** Unlatch the removed host's E2EE v2 pins, unless another saved environment still pins the key. */
export function forgetUnreferencedHostPins(
  userDataPath: string,
  removed: KnownRuntimeEnvironment,
  remaining: readonly KnownRuntimeEnvironment[]
): void {
  configureRemoteRuntimeE2EEV2HostLatch(userDataPath)
  const stillPinned = new Set(
    remaining.flatMap((environment) =>
      environment.endpoints.map(({ publicKeyB64 }) => publicKeyB64)
    )
  )
  const latch = remoteRuntimeE2EEV2HostLatchStore()
  for (const { publicKeyB64 } of removed.endpoints) {
    if (!stillPinned.has(publicKeyB64)) {
      latch.unlatch(publicKeyB64)
    }
  }
}
