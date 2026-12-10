import { MioRuntimeRpcServer } from '../../runtime/rpc/server/runtime-rpc'
import type { MioRuntimeService } from '../../runtime/mio-runtime'
import { desktopLauncherChannel } from '../host-lifecycle/miod-lifecycle'
import type { MiodOptions } from '../serve-startup/miod-start-contract'
import { resolveMiodWebClientRoot } from '../serve-startup/miod-command-arguments'
import {
  clearDesktopRuntimeFallbackPort,
  miodWsPortOptions
} from '../serve-startup/miod-ws-port-policy'

export async function createMiodRuntimeRpcServer(
  runtime: MioRuntimeService,
  userDataPath: string,
  options: MiodOptions,
  bindHost: string
): Promise<MioRuntimeRpcServer> {
  await clearDesktopRuntimeFallbackPort(userDataPath)
  return new MioRuntimeRpcServer({
    runtime,
    userDataPath,
    enableWebSocket: true,
    // Pin operator exposure across restarts; pairing must not silently widen a loopback bind.
    ...(desktopLauncherChannel && options.bind === undefined
      ? { ignoreLegacyBootstrapRuntimeExposure: true }
      : { pinnedBindHost: bindHost }),
    serveNetworkSources: {
      allowPublic: options.allowPublic === true,
      refusePublic: options.refusePublic === true,
      pairingAddress: options.pairingAddress ?? null
    },
    webClientRoot: resolveMiodWebClientRoot(options.webClientRoot),
    ...miodWsPortOptions(options.port)
  })
}
