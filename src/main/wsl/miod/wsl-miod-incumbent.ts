/** E1: open a temporary bridge for incumbent census before activation. Unproven state is unverifiable, never zero; WSL has no standing deploy tunnel. */
import { pairedRuntimeConnectionFromOffer } from '../../../shared/remote-runtime/pairing/paired-runtime-connection'
import { parsePairingCode } from '../../../shared/remote-runtime/pairing/pairing'
import type { PairingOffer } from '../../../shared/remote-runtime/pairing/mobile-relay-pairing-offer'
import { MIOD_MANAGED_REMOTE_PORT } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import {
  type MiodTerminalCensus,
  UNVERIFIABLE_MIOD_TERMINAL_CENSUS
} from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import type { ServeReadiness } from '../../server/serve-readiness'
import { probeActiveMiodReadiness } from '../../managed-server/activation/miod-active-readiness'
import { miodBoundPort } from '../../managed-server/lifecycle/miod-managed-bound-port'
import { managedMiodInstallDir } from '../../managed-server/lifecycle/miod-managed-runtime-context'
import { wakeStoppedManagedMiod } from '../../managed-server/lifecycle/miod-managed-wake'
import type { MiodRemoteContext } from '../../managed-server/install/miod-remote-context'
import type { MiodSlotOptions } from '../../managed-server/activation/miod-recovery-slot'
import { readRemoteMiodBuildHash } from '../../managed-server/install/miod-remote-build-hash'
import {
  requestMiodTerminalCensus,
  type MiodTerminalCensusRequestOptions
} from '../../managed-server/lifecycle/miod-terminal-census-client'
import { updateTerminalCounts } from '../../managed-server/activation/miod-fenced-stop'
import { tunneledMiodPairingCode } from '../../managed-server/lifecycle/miod-tunneled-pairing'
import type { StartedPortForward } from '../../ssh/port-forwarding/ssh-port-forward-provider'
import type { MiodHostTransport } from '../../managed-server/install/miod-host-transport'
import type { WslMiodHostTarget } from './wsl-miod-host-target'
import { listenWslMiodStdioBridge } from './wsl-miod-stdio-bridge'

export type WslMiodIncumbent = {
  census: MiodTerminalCensus
  /** The incumbent's proven readiness; null when it could not be started or proven. */
  readiness: ServeReadiness | null
  /** Recount without wake and close terminal admission before activation stops the incumbent; unreadable never means zero. */
  recount: () => Promise<MiodTerminalCensus>
  /** Reopens the admission `recount` closed, when the incumbent keeps running. */
  releaseAdmission: () => Promise<void>
}

type IncumbentArgs = {
  context: MiodRemoteContext<WslMiodHostTarget>
  slot: MiodSlotOptions
  /** This desktop's enrolled pairing; null before its first pairing. */
  paired?: PairingOffer | null
}

const UNREADABLE: WslMiodIncumbent = {
  census: UNVERIFIABLE_MIOD_TERMINAL_CENSUS,
  readiness: null,
  recount: async () => UNVERIFIABLE_MIOD_TERMINAL_CENSUS,
  releaseAdmission: async () => {}
}

/** An incumbent never woken has no daemon to ask; say which check stopped it, not that the daemon was silent. */
function unreadableBecause(because: string): WslMiodIncumbent {
  const census = {
    ...UNVERIFIABLE_MIOD_TERMINAL_CENSUS,
    unansweredBecause: because
  }
  return { ...UNREADABLE, census, recount: async () => census }
}

function wakeBlockedReason(
  wake: Awaited<ReturnType<typeof wakeStoppedManagedMiod>>,
  version: string
): string | null {
  if (wake.outcome === 'unverifiable') {
    return (
      `Mio could not tell whether miod ${version} is still running on the host: its PID ` +
      'check was inconclusive, or another process still runs that build.'
    )
  }
  if (wake.outcome === 'fenced') {
    return 'Another launch or update holds the activation lock on the host.'
  }
  return wake.outcome === 'recovery-refused' ? wake.reason : null
}

export type WslMiodIncumbentDependencies = {
  wake: typeof wakeStoppedManagedMiod
  probe: typeof probeActiveMiodReadiness
  readBuildHash: typeof readRemoteMiodBuildHash
  listen: (
    transport: MiodHostTransport,
    remotePort: number,
    target: WslMiodHostTarget
  ) => Promise<StartedPortForward>
  census: typeof requestMiodTerminalCensus
}

const DEFAULT_DEPENDENCIES: WslMiodIncumbentDependencies = {
  wake: wakeStoppedManagedMiod,
  probe: probeActiveMiodReadiness,
  readBuildHash: readRemoteMiodBuildHash,
  listen: (transport, remotePort, target) =>
    listenWslMiodStdioBridge(transport, {
      environmentId: target.id,
      distro: target.distro,
      remotePort,
      localPort: 0,
      label: `Mio server in WSL: ${target.label} (update check)`
    }),
  census: requestMiodTerminalCensus
}

/** Wake reboot/idle-stopped incumbent, census its daemon, then close the temporary bridge before returning. */
export async function readWslMiodIncumbent(
  args: IncumbentArgs,
  dependencies: WslMiodIncumbentDependencies = DEFAULT_DEPENDENCIES
): Promise<WslMiodIncumbent> {
  const record = args.context.activationRecord
  const activatedAt = record.activatedAt ? Date.parse(record.activatedAt) : Number.NaN
  if (!record.active || !Number.isFinite(activatedAt) || activatedAt < 0) {
    return UNREADABLE
  }
  let readiness: ServeReadiness
  try {
    const wake = await dependencies.wake(args.slot)
    if (wake.outcome === 'started') {
      readiness = wake.readiness
    } else if (wake.outcome === 'serving') {
      const remoteInstallDir = managedMiodInstallDir(args.context, record.active)
      readiness = await dependencies.probe(
        { ...args.slot, remoteInstallDir },
        {
          buildHash: await dependencies.readBuildHash(args.slot, remoteInstallDir),
          fullVersion: record.active
        }
      )
    } else {
      const because = wakeBlockedReason(wake, record.active)
      return because ? unreadableBecause(because) : UNREADABLE
    }
  } catch {
    return UNREADABLE
  }
  const counts = updateTerminalCounts((options) =>
    countIncumbentTerminals(args, readiness, activatedAt, dependencies, options)
  )
  return {
    census: await counts.countFirst(),
    readiness,
    recount: counts.recountCensus,
    releaseAdmission: counts.releaseIncumbentAdmission
  }
}

async function countIncumbentTerminals(
  args: IncumbentArgs,
  readiness: ServeReadiness,
  activatedAt: number,
  dependencies: WslMiodIncumbentDependencies,
  options: MiodTerminalCensusRequestOptions
): Promise<MiodTerminalCensus> {
  let forward: StartedPortForward | null = null
  try {
    forward = await dependencies.listen(
      args.slot.conn,
      miodBoundPort(readiness) ?? MIOD_MANAGED_REMOTE_PORT,
      args.context.target
    )
    // Use enrolled grants; startup offers would enroll a fresh device on every census.
    const offer = parsePairingCode(
      tunneledMiodPairingCode(readiness, forward.entry.localPort, args.paired)
    )
    if (!offer) {
      return UNVERIFIABLE_MIOD_TERMINAL_CENSUS
    }
    return await dependencies.census(
      pairedRuntimeConnectionFromOffer(offer),
      activatedAt,
      undefined,
      options
    )
  } catch {
    return UNVERIFIABLE_MIOD_TERMINAL_CENSUS
  } finally {
    await forward?.close().catch(() => {})
  }
}
