import type { WslHostDeferredUpdate } from '../../../shared/remote-runtime/wsl-hosts/wsl-host-types'
import type { PairingOffer } from '../../../shared/remote-runtime/pairing/mobile-relay-pairing-offer'
import type { MiodTunnelIdentity } from '../../managed-server/lifecycle/miod-managed-tunnel-identity'
import type { ServeReadiness } from '../../server/serve-readiness'
import type { MiodHostTransport } from '../../managed-server/install/miod-host-transport'
import type { StartedPortForward } from '../../ssh/port-forwarding/ssh-port-forward-provider'
import type { WslDistroHolder } from '../discovery/wsl-distro-holder-types'
import type { WslMiodConnectionStatus } from './wsl-miod-connection-status'
import type { WslMiodDeployOptions, WslMiodLaunch } from './wsl-miod-launch-contract'
import type { WslMiodHostTarget } from './wsl-miod-host-target'
import type { WslMiodPairingRecovery } from './wsl-miod-pairing-identity'
import type { WslMiodStdioBridgeOptions } from './wsl-miod-stdio-bridge'

/** One open bridge to a distro's miod, as the connection manager publishes it. */
export type WslMiodConnection = {
  distro: string
  environmentId: string
  /** The loopback port on this machine the pairing offer points at. */
  localPort: number
  /** miod's port inside the distro. */
  remotePort: number
  fullVersion: string
  /** miod's pid inside the distro, from its pid file; null when unreadable. */
  pid: number | null
  /** The Linux account miod runs as; null when the launch couldn't read it. */
  linuxUser: string | null
  /** The distro's default account when it differs from `linuxUser`. */
  defaultLinuxUser: string | null
  /** miod's pairing code, with its endpoint rewritten to `ws://127.0.0.1:<localPort>`. */
  pairingOffer: string
  /** An app update the incumbent `fullVersion` is waiting to take (live terminals). */
  deferredUpdate: WslHostDeferredUpdate | null
  close(): Promise<void>
}

export type WslMiodConnectionDependencies = {
  holder?: WslDistroHolder
  getPairingOffer?: (environmentId: string) => PairingOffer | null | Promise<PairingOffer | null>
  /** The bridge port the host's record saved: rebinding it keeps the pairing across app restarts. */
  recordedLocalPort?: (environmentId: string) => number | null | Promise<number | null>
  deployAndLaunch?: (distro: string, options: WslMiodDeployOptions) => Promise<WslMiodLaunch>
  createTransport?: (target: WslMiodHostTarget) => MiodHostTransport
  listen?: (
    transport: MiodHostTransport,
    options: WslMiodStdioBridgeOptions
  ) => Promise<StartedPortForward>
  verifyIdentity?: (pairingOffer: string, readiness: ServeReadiness) => Promise<MiodTunnelIdentity>
  /** Re-pairs a refused enrolled token; without it a refusal fails the connect. */
  pairingRecovery?: Omit<WslMiodPairingRecovery, 'environmentId'>
  /** A connection (re)opened, its offer changed, or its status moved; null once it closed. */
  onChange?: (
    distro: string,
    connection: WslMiodConnection | null,
    status: WslMiodConnectionStatus
  ) => void
}
