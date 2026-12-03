// Preferred ports may belong to other runtimes; tunnel to the active slot's published bound port.
import {
  getRuntimeSshAccess,
  type KnownRuntimeEnvironment
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { ServeReadiness } from '../../server/serve-readiness'
import { managedMiodInstallDir } from './miod-managed-runtime-context'
import { resolveMiodRemoteContext } from '../install/miod-remote-context'
import {
  parseMiodReadinessWaitOutput,
  readMiodReadinessNowCommand
} from '../install/miod-remote-readiness-wait'
import { execMiodRemote, type MiodRemoteExecTarget } from '../install/miod-remote-runtime-control'
import type { MiodHostTarget, MiodHostTransport } from '../install/miod-host-transport'
import { parsePairingCode } from '../../../shared/remote-runtime/pairing/pairing'

export type MiodTunnelPortInput = {
  environment: KnownRuntimeEnvironment
  target: SshTarget
  connection: MiodHostTransport
}

export function miodBoundPort(readiness: Pick<ServeReadiness, 'boundEndpoint'>): number | null {
  if (!readiness.boundEndpoint) {
    return null
  }
  try {
    const port = Number(new URL(readiness.boundEndpoint).port)
    return Number.isInteger(port) && port > 0 && port <= 65_535 ? port : null
  } catch {
    return null
  }
}

async function readManagedMiodSlotReadiness(
  target: MiodRemoteExecTarget & { remoteInstallDir: string }
): Promise<ServeReadiness | null> {
  const parsed = parseMiodReadinessWaitOutput(
    target.host,
    await execMiodRemote(target, readMiodReadinessNowCommand(target.host, target.remoteInstallDir))
  )
  return parsed.state === 'ready' ? parsed.readiness : null
}

export async function readActiveManagedMiodReadiness(input: {
  target: MiodHostTarget
  connection: MiodHostTransport
}): Promise<ServeReadiness | null> {
  const context = await resolveMiodRemoteContext(input.target, input.connection)
  const active = context.activationRecord.active
  if (!active) {
    return null
  }
  return readManagedMiodSlotReadiness({
    conn: context.connection,
    host: context.host,
    remoteHome: context.remoteHome,
    remoteInstallDir: managedMiodInstallDir(context, active)
  })
}

async function readActiveSlotBoundPort(input: MiodTunnelPortInput): Promise<number | null> {
  if (!input.environment.miodDeployment) {
    return null
  }
  const readiness = await readActiveManagedMiodReadiness(input)
  return readiness ? miodBoundPort(readiness) : null
}

export async function resolveManagedMiodTunnelPort(input: MiodTunnelPortInput): Promise<number> {
  const access = getRuntimeSshAccess(input.environment)
  if (!access) {
    throw new Error('Managed miod environment is missing its SSH tunnel dependency.')
  }
  try {
    return (await readActiveSlotBoundPort(input)) ?? access.remotePort
  } catch (error) {
    // Post-forward identity validation still detects a wrong server when falling back.
    console.warn(
      '[ssh] Could not read the managed Mio server port; trying the preferred one:',
      error
    )
    return access.remotePort
  }
}

/** Missing or unreadable published ports never justify moving an existing tunnel. */
export async function readManagedMiodPublishedPort(
  input: MiodTunnelPortInput
): Promise<number | null> {
  try {
    return await readActiveSlotBoundPort(input)
  } catch {
    return null
  }
}

/** The server key the active slot offers to new pairings; null when unpublished or unreadable. */
export async function readManagedMiodPublishedKey(
  input: MiodTunnelPortInput
): Promise<string | null> {
  if (!input.environment.miodDeployment) {
    return null
  }
  try {
    const readiness = await readActiveManagedMiodReadiness(input)
    return readiness?.pairing.available
      ? (parsePairingCode(readiness.pairing.url)?.publicKeyB64 ?? null)
      : null
  } catch {
    return null
  }
}
