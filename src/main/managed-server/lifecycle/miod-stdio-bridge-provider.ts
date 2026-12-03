// Lost channels drop their sockets but keep the listener; tunnel reconnect logic owns recovery.
import { MiodStdioBridgeUnavailableError } from '../../miod/diagnostics/miod-host-unavailable'
import type { MiodHostTransport } from '../install/miod-host-transport'
import {
  checkMiodStdioBridge,
  openMiodStdioBridgeChannel,
  resolveMiodStdioBridge,
  type MiodStdioBridge
} from './miod-stdio-bridge'
import { listenMiodStdioBridge } from './miod-stdio-bridge-listener'

import type { RemoteCommandChannel } from '../install/remote-install-transport'
import type { SshConnection } from '../../ssh/connection/ssh-connection'
import type {
  PortForwardStartOptions,
  SshPortForwardProvider,
  StartedPortForward
} from '../../ssh/port-forwarding/ssh-port-forward-provider'

export type MiodStdioBridgeDependencies = {
  resolveBridge: (conn: MiodHostTransport, port: number) => Promise<MiodStdioBridge>
  checkBridge: (conn: MiodHostTransport, bridge: MiodStdioBridge) => Promise<unknown>
  openChannel: (conn: MiodHostTransport, bridge: MiodStdioBridge) => Promise<RemoteCommandChannel>
}

export const MIOD_STDIO_BRIDGE_DEPENDENCIES: MiodStdioBridgeDependencies = {
  resolveBridge: resolveMiodStdioBridge,
  checkBridge: checkMiodStdioBridge,
  openChannel: openMiodStdioBridgeChannel
}

export class MiodStdioBridgePortForwardProvider implements SshPortForwardProvider {
  constructor(
    private readonly dependencies: MiodStdioBridgeDependencies = MIOD_STDIO_BRIDGE_DEPENDENCIES
  ) {}

  canHandle(conn: SshConnection): boolean {
    return conn.getClient() !== null || conn.usesSystemSshTransport()
  }

  start(conn: SshConnection, options: PortForwardStartOptions): Promise<StartedPortForward> {
    return startMiodStdioBridge(conn, options, this.dependencies)
  }
}

export async function startMiodStdioBridge(
  host: MiodHostTransport,
  options: PortForwardStartOptions,
  deps: MiodStdioBridgeDependencies,
  maxChannels?: number
): Promise<StartedPortForward> {
  let bridge: Promise<MiodStdioBridge> | null = null
  // Retry failed bridge resolution on the next socket.
  const resolveBridge = (): Promise<MiodStdioBridge> => {
    bridge ??= deps.resolveBridge(host, options.remotePort).catch((error: unknown) => {
      bridge = null
      throw error
    })
    return bridge
  }
  try {
    await deps.checkBridge(host, await resolveBridge())
  } catch (error) {
    if (error instanceof MiodStdioBridgeUnavailableError) {
      throw error
    }
    // Lost contact does not prove bridge absence; let new sockets resolve it again.
    console.warn('[ssh] Mio stdio bridge check was unverifiable:', error)
  }
  return listenMiodStdioBridge(
    options,
    async () => {
      const resolved = await resolveBridge()
      return { channel: await deps.openChannel(host, resolved), mode: resolved.mode }
    },
    maxChannels
  )
}
