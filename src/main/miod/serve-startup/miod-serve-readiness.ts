import type { ServeReadiness } from '../../server/serve-readiness'
import type { MioRuntimeRpcServer } from '../../runtime/rpc/server/runtime-rpc'
import { buildServePairingReadiness } from '../../server/serve-pairing-readiness'
import type { MiodHealth } from '../diagnostics/miod-health'
import { desktopLauncherChannel } from '../host-lifecycle/miod-lifecycle'
import type { MiodOptions } from './miod-start-contract'

export async function buildMiodServeReadiness(input: {
  options: MiodOptions
  runtimeId: string
  rpc: Pick<MioRuntimeRpcServer, 'getWebSocketEndpoint' | 'createPairingOffer'>
  collectHealth: () => Promise<MiodHealth>
}): Promise<ServeReadiness> {
  return {
    runtimeId: input.runtimeId,
    ...(await buildServePairingReadiness(
      { ...input.options, localDesktop: desktopLauncherChannel && !input.options.pairingAddress },
      input.rpc
    )),
    // WSL CLI reconciliation runs only in desktop launch, so no repair is pending here.
    managedWslCliReconciliation: 'settled',
    // Deployers inspect readiness health to reject hosts whose terminal daemon is unavailable.
    health: await input.collectHealth()
  }
}
