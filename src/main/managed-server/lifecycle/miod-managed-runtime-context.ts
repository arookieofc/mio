import { resolveEnvironment } from '../../../shared/remote-runtime/host-store/runtime-environment-store'
import {
  isMiodUncountedTerminalsDeferral,
  MIOD_UPDATE_TERMINALS_RUNNING_CODE
} from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import {
  getMiodSshDeployment,
  type KnownRuntimeEnvironment,
  type MiodSshDeploymentLink
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import { getManagedMiodFenceEnvironmentId } from '../../../shared/remote-runtime/ssh/managed-miod-ssh-owner'
import type { ServeReadiness } from '../../server/serve-readiness'
import { computeLocalMiodBuildHash } from '../install/miod-local-build-hash'

import type { MiodHostTarget } from '../install/miod-host-transport'
import type { MiodActivationRecord } from '../activation/miod-activation-record'
import {
  admitConfirmedIncumbent,
  admitMiodRecordForIntent,
  type MiodUpdateIntent
} from './miod-managed-update-decision'
import {
  type MiodTerminalCensus,
  UNVERIFIABLE_MIOD_TERMINAL_CENSUS
} from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import { probeActiveMiodReadiness } from '../activation/miod-active-readiness'
import { resolveMiodRemoteContext, type MiodRemoteContext } from '../install/miod-remote-context'
import { MIOD_INSTALL_MODEL } from '../install/remote-install-model'
import { computeRemoteInstallDir } from '../install/remote-versioned-install'
import {
  getSshConnectionManager,
  getSshTargetRegistryStore
} from '../../ssh/targets/ssh-target-registry'

const MIOD_BIND_HOST = '127.0.0.1'

// Pinned slots must fail on absent markers rather than silently use host Node.
const MANAGED_MIOD_LEGACY_NODE_PATH = ''

export function requireManagedMiodInfrastructure() {
  const targetStore = requireManagedMiodTargetStore()
  const connectionManager = getSshConnectionManager()
  if (!connectionManager) {
    throw new Error('SSH is unavailable on this client; this host’s Mio server is unverifiable.')
  }
  return { connectionManager, targetStore, claims: targetStore.getMiodRuntimeClaims() }
}

export function requireManagedMiodTargetStore() {
  const targetStore = getSshTargetRegistryStore()
  if (!targetStore) {
    throw new Error('SSH target state is unavailable; this host’s Mio server is unverifiable.')
  }
  return targetStore
}

export const WSL_HOST_SERVER_ACTION_MESSAGE =
  'Mio runs this server in a WSL distro for you. To stop it, remove the WSL host in Mio; to remove the host without contacting its distro, run `mio environment forget --environment <name> --yes`.'

export async function requireManagedMiodEnvironment(
  userDataPath: string,
  selector: string
): Promise<{ environment: KnownRuntimeEnvironment; deployment: MiodSshDeploymentLink }> {
  const environment = await resolveEnvironment(userDataPath, selector)
  const deployment = getMiodSshDeployment(environment)
  // #49180: a WSL host's server is stopped by removing the host, not by these SSH actions.
  if (environment.miodDeployment?.kind === 'wsl') {
    throw new Error(WSL_HOST_SERVER_ACTION_MESSAGE)
  }
  if (!deployment || environment.connectionDependency !== 'ssh-tunnel') {
    throw new Error('This server is not managed through an miod SSH deployment.')
  }
  return { environment, deployment }
}

export async function resolveLinkedMiodContext(
  environment: KnownRuntimeEnvironment,
  deployment: MiodSshDeploymentLink,
  signal?: AbortSignal
): Promise<MiodRemoteContext> {
  const { connectionManager, targetStore } = requireManagedMiodInfrastructure()
  const target = targetStore.getTarget(deployment.sshTargetId)
  if (
    !target ||
    target.generation !== deployment.sshTargetGeneration ||
    getManagedMiodFenceEnvironmentId(target) !== environment.id
  ) {
    throw new Error('The SSH registration for this host’s Mio server is no longer valid.')
  }
  const connection = await connectionManager.connect(target)
  return resolveMiodRemoteContext(target, connection, signal)
}

export function managedMiodSlot(
  context: MiodRemoteContext<MiodHostTarget>,
  port: number,
  signal?: AbortSignal
) {
  return {
    conn: context.connection,
    host: context.host,
    remoteHome: context.remoteHome,
    nodePath: MANAGED_MIOD_LEGACY_NODE_PATH,
    userDataDir: context.userDataDir,
    bindHost: MIOD_BIND_HOST,
    port,
    signal
  }
}

export function managedMiodInstallDir(
  context: MiodRemoteContext<MiodHostTarget>,
  version: string
): string {
  return computeRemoteInstallDir(
    MIOD_INSTALL_MODEL,
    context.remoteHome,
    version,
    context.host.pathFlavor
  )
}

/** Accept readiness only from the build this client holds. */
export function probeManagedMiodReadiness(
  context: MiodRemoteContext<MiodHostTarget>,
  localMiodDir: string,
  fullVersion: string,
  signal?: AbortSignal
): Promise<ServeReadiness> {
  return probeActiveMiodReadiness(
    {
      conn: context.connection,
      host: context.host,
      remoteInstallDir: managedMiodInstallDir(context, fullVersion),
      signal
    },
    { buildHash: computeLocalMiodBuildHash(localMiodDir), fullVersion }
  )
}

export function managedMiodDeployPolicy(
  context: Pick<MiodRemoteContext<MiodHostTarget>, 'activationRecord'>,
  appVersion: string,
  intent: MiodUpdateIntent,
  /** Update anyway's confirmed incumbent: a build activated since then is refused. */
  confirmed?: { incumbentVersion: string | null }
): {
  census: MiodTerminalCensus
  recountCensus: () => Promise<MiodTerminalCensus>
  releaseIncumbentAdmission: () => Promise<void>
  censusRecord: MiodActivationRecord
  admitRecord: (record: MiodActivationRecord, candidateVersion: string) => string | null
} {
  // Only the active daemon can count sessions; guessing zero risks restarting live terminals.
  const census: MiodTerminalCensus = context.activationRecord.active
    ? UNVERIFIABLE_MIOD_TERMINAL_CENSUS
    : { liveSessions: 0, startedSinceActivation: 0, daemonProtocolVersion: null }
  return {
    census,
    recountCensus: async () => census,
    releaseIncumbentAdmission: async () => {},
    censusRecord: context.activationRecord,
    // Only the fenced read can reject newer migrated state or rolled-back builds on this unlinked path.
    admitRecord: confirmed
      ? admitConfirmedIncumbent(
          admitMiodRecordForIntent(intent, appVersion),
          confirmed.incumbentVersion
        )
      : admitMiodRecordForIntent(intent, appVersion)
  }
}

// Force can override live terminal counts, and an answered uncounted census once the planner proves no daemon is running.
export function isForceableMiodDeferral(deferral: { code: string; forceable?: true }): boolean {
  return (
    deferral.code === MIOD_UPDATE_TERMINALS_RUNNING_CODE ||
    (deferral.forceable === true && isMiodUncountedTerminalsDeferral(deferral.code))
  )
}
