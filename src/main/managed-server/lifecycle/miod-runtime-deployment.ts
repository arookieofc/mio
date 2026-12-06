// Target claims preserve environment identity so interrupted deploys resume the same registration.
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { randomUUID } from 'node:crypto'
import { assertRuntimeEnvironmentNotReconciling } from '../../../shared/remote-runtime/host-catalog/runtime-environment-reconciliation-record'
import { listEnvironments } from '../../../shared/remote-runtime/host-store/runtime-environment-store'
import { addManagedMiodEnvironment } from '../../../shared/remote-runtime/host-store/runtime-environment-managed-miod-store'
import {
  getMiodSshDeployment,
  redactRuntimeEnvironment
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import {
  MIOD_MANAGED_REMOTE_PORT,
  type MiodManagedDeferral,
  type MiodManagedDeployResult
} from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import { getManagedMiodFenceEnvironmentId } from '../../../shared/remote-runtime/ssh/managed-miod-ssh-owner'
import { runTargetLifecycle } from '../../ipc/ssh/ssh-target-lifecycle-queue'
import { materializeMiodArtifact } from '../../miod/artifact-slots/miod-artifact-materializer'
import {
  closeMiodManagedTunnel,
  ensureMiodManagedTunnel,
  startMiodManagedTunnel
} from './miod-managed-tunnel'
import { recoverInterruptedMiodActivation } from '../activation/miod-activation-recovery'
import { wakeAlreadyActiveMiod } from './miod-already-active-wake'
import { readMiodActivationRecord } from '../activation/miod-activation-record-store'
import { resolveMiodRemoteContext, type MiodRemoteContext } from '../install/miod-remote-context'
import { deployMiod } from '../install/miod-remote-deploy'
import { holdWslForSshUpgrade } from '../../wsl/execution/wsl-ssh-upgrade-hold'
import {
  adoptRunningMiodVersion,
  type MiodRunningAdoption
} from '../activation/miod-running-version-adoption'
import { readLocalFullVersion } from '../install/remote-versioned-install'

import { MIOD_ACTIVATION_POLICY_REFUSED_CODE } from '../activation/miod-installed-activation'
import { pruneManagedMiodVersions } from './miod-managed-version-gc'
import { tunneledMiodPairingCode } from './miod-tunneled-pairing'
import { resolveMiodMigrationFence } from '../../ssh/migration-source/miod-migration-source-fence'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import { findCollidingEnvironmentName } from '../../../shared/remote-runtime/host-catalog/runtime-environment-name-collision'
import { deployedMiodTunnelChecks } from './miod-managed-tunnel-identity'
import {
  isForceableMiodDeferral,
  managedMiodDeployPolicy,
  managedMiodSlot,
  probeManagedMiodReadiness,
  requireManagedMiodInfrastructure
} from './miod-managed-runtime-context'

export async function createManagedMiodEnvironment(
  userDataPath: string,
  args: {
    name: string
    sshTargetId: string
    force?: boolean
    signal?: AbortSignal
    migration?: boolean
  }
): Promise<MiodManagedDeployResult> {
  return runTargetLifecycle(args.sshTargetId, async () => {
    const { connectionManager, targetStore, claims } = requireManagedMiodInfrastructure()
    const environmentId =
      getManagedMiodFenceEnvironmentId(targetStore.getTarget(args.sshTargetId)) ?? randomUUID()
    // Duplicate/name checks before an add: a crash-zeroed list (#18766) must read as empty here.
    const environments = await listEnvironments(userDataPath, { recoverBlankStore: true })
    const registered = environments.find((entry) => entry.id === environmentId)
    if (registered) {
      assertRuntimeEnvironmentNotReconciling(registered)
      if (getMiodSshDeployment(registered)?.sshTargetId !== args.sshTargetId) {
        throw new Error('The SSH target is owned by a server that is not deployed on it.')
      }
    }
    const namesake = findCollidingEnvironmentName(
      environments.filter((entry) => entry.id !== environmentId),
      args.name
    )
    if (namesake) {
      throw new Error(`A server named "${namesake.name}" already exists.`)
    }
    const current = targetStore.getTarget(args.sshTargetId)
    if (args.migration) {
      assertMigrationFence(userDataPath, current, environmentId, args.name)
    }
    const claimed = claims.claim(args.sshTargetId, environmentId, {
      ...(args.migration ? {} : { deployName: args.name }),
      ownerRecorded:
        Boolean(args.migration) || Boolean(current?.miodProvisioning) || Boolean(registered)
    })
    await claims.flush(args.signal)
    const targetGeneration = claimed.generation
    if (targetGeneration === undefined) {
      throw new Error('The SSH registration for this host’s Mio server has no durable generation.')
    }
    if (registered && getMiodSshDeployment(registered)?.sshTargetGeneration !== targetGeneration) {
      throw new Error('The saved Mio server for this host has a stale SSH target generation.')
    }
    let environmentRegistered = false
    try {
      const connection = await connectionManager.connect(claimed)
      let context = await resolveMiodRemoteContext(claimed, connection, args.signal)
      const slot = managedMiodSlot(context, MIOD_MANAGED_REMOTE_PORT, args.signal)
      const recovery = await recoverInterruptedMiodActivation(slot)
      if (recovery.outcome === 'pending' || recovery.outcome === 'refused') {
        throw new Error(recovery.reason)
      }
      if (recovery.outcome === 'recovered') {
        context = { ...context, activationRecord: await readMiodActivationRecord(slot) }
      }
      if (registered) {
        environmentRegistered = true
        const current = await ensureMiodManagedTunnel(userDataPath, registered.id)
        const activeVersion = context.activationRecord.active
        if (!activeVersion) {
          throw new Error('This host’s Mio server has no active runtime version.')
        }
        return {
          outcome: 'already-current',
          environment: redactRuntimeEnvironment(current),
          activeVersion
        }
      }
      const localMiodDir = await materializeMiodArtifact(context.serverTarget, {
        signal: args.signal
      })
      // Adopt before upload: only the paired incumbent can count terminals; redeploy would defer.
      const localVersion = await readLocalFullVersion(localMiodDir)
      const adopted = args.force
        ? null
        : await adoptRunningMiodVersion(slot, context.activationRecord, localVersion)
      const { active } = context.activationRecord
      if (!adopted && !args.force && active && active !== localVersion) {
        // Wake may observe a peer's changed record; census admission must use that same record.
        context = { ...context, activationRecord: await readMiodActivationRecord(slot) }
      }
      const serving: DeployedMiod | MiodManagedDeferral =
        adopted ?? (await deployOwnMiod(context, { ...slot, conn: connection }, localMiodDir, args))
      if ('outcome' in serving) {
        return serving
      }
      // Read the bound port: the preferred port may belong to another host process.
      const tunnel = deployedMiodTunnelChecks(serving.readiness, serving.reprobe)
      const localPort = await startMiodManagedTunnel(
        environmentId,
        claimed,
        connection,
        tunnel.remotePort,
        { ...tunnel, preferredPort: MIOD_MANAGED_REMOTE_PORT }
      )
      const environment = await addManagedMiodEnvironment(userDataPath, {
        id: environmentId,
        name: args.name,
        pairingCode: tunneledMiodPairingCode(tunnel.readiness(), localPort),
        miodDeployment: {
          sshTargetId: claimed.id,
          sshTargetGeneration: targetGeneration,
          localPort,
          remotePort: MIOD_MANAGED_REMOTE_PORT
        }
      })
      environmentRegistered = true
      return {
        outcome: serving.created ? 'created' : 'already-current',
        environment: redactRuntimeEnvironment(environment),
        activeVersion: serving.version
      }
    } finally {
      if (!environmentRegistered) {
        await closeMiodManagedTunnel(environmentId).catch(() => undefined)
      }
    }
  })
}

type DeployedMiod = MiodRunningAdoption & { created?: true }

async function deployOwnMiod(
  context: MiodRemoteContext<SshTarget>,
  slot: ReturnType<typeof managedMiodSlot>,
  localMiodDir: string,
  args: { force?: boolean; signal?: AbortSignal }
): Promise<DeployedMiod | MiodManagedDeferral> {
  // Windows can idle out a loopback WSL distro mid-upload; keep it running for this deploy.
  const hold = await holdWslForSshUpgrade(context, args.signal)
  try {
    return await deployHeldMiod(context, slot, localMiodDir, args)
  } finally {
    hold?.release()
  }
}

async function deployHeldMiod(
  context: MiodRemoteContext<SshTarget>,
  slot: ReturnType<typeof managedMiodSlot>,
  localMiodDir: string,
  args: { force?: boolean; signal?: AbortSignal }
): Promise<DeployedMiod | MiodManagedDeferral> {
  const appVersion = getAppEnvironment().getVersion()
  const deployResult = await deployMiod({
    ...slot,
    localMiodDir,
    target: context.serverTarget,
    ...managedMiodDeployPolicy(context, appVersion, args.force ? 'force' : 'connect'),
    force: args.force,
    appVersion
  })
  if (deployResult.outcome === 'installed-not-activated') {
    return {
      outcome: 'deferred',
      candidateVersion: deployResult.fullVersion,
      code: deployResult.code,
      reason: deployResult.reason,
      forceable:
        isForceableMiodDeferral(deployResult) ||
        deployResult.code === MIOD_ACTIVATION_POLICY_REFUSED_CODE
    }
  }
  if (deployResult.outcome === 'already-active') {
    await wakeAlreadyActiveMiod(slot)
  }
  const reprobe = () =>
    probeManagedMiodReadiness(context, localMiodDir, deployResult.fullVersion, args.signal)
  const readiness = await reprobe()
  await pruneManagedMiodVersions({
    slot,
    serverTarget: context.serverTarget,
    activeVersion: deployResult.fullVersion,
    readiness
  })
  return {
    version: deployResult.fullVersion,
    readiness,
    reprobe,
    ...(deployResult.outcome === 'already-active' ? {} : { created: true as const })
  }
}

function assertMigrationFence(
  userDataPath: string,
  target: SshTarget | undefined,
  environmentId: string,
  name: string
): void {
  const fence = target ? resolveMiodMigrationFence(userDataPath, target) : null
  if (
    fence?.state !== 'fenced' ||
    fence.cutover.destinationEnvironmentId !== environmentId ||
    fence.cutover.destinationName !== name
  ) {
    throw new Error('miod_migration_fence_required')
  }
}
