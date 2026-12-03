import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { redactRuntimeEnvironment } from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import type {
  MiodManagedDeployResult,
  MiodManagedPastLiveTerminals
} from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'

import { materializeMiodArtifact } from '../../miod/artifact-slots/miod-artifact-materializer'
import { holdWslForSshUpgrade } from '../../wsl/execution/wsl-ssh-upgrade-hold'
import { wakeAlreadyActiveMiod } from './miod-already-active-wake'
import {
  clearManagedMiodUpdateDeferral,
  recordManagedMiodUpdateDeferral
} from './miod-managed-update-deferrals'

import {
  isForceableMiodDeferral,
  managedMiodSlot,
  probeManagedMiodReadiness,
  resolveLinkedMiodContext
} from './miod-managed-runtime-context'

import type { requireManagedMiodEnvironment } from './miod-managed-runtime-context'

import type { MiodRemoteContext } from '../install/miod-remote-context'
import { deployMiod } from '../install/miod-remote-deploy'
import type { MiodDeployOptions } from '../install/miod-remote-deploy'
import type { MiodUpdateForce } from '../activation/miod-update-plan'
import { MIOD_ACTIVATION_POLICY_REFUSED_CODE } from '../activation/miod-installed-activation'
import { pruneManagedMiodVersions, pruneSupersededMiodCandidates } from './miod-managed-version-gc'

import { clearMiodUpdateFailedThisLaunch } from './miod-managed-update-failure-memory'
import {
  admitConfirmedIncumbent,
  admitMiodRecordForIntent,
  managedMiodUpdateForce
} from './miod-managed-update-decision'
import { collectManagedTerminalCensus } from './miod-terminal-census-client'
import { updateTerminalCounts } from '../activation/miod-fenced-stop'
import { refreshMaintainedMiodPairing } from './miod-maintenance-pairing-refresh'
import type { LifecycleArgs } from './miod-managed-lifecycle'
import { withManagedMiodLifecycle, followLaunchedServerPort } from './miod-managed-lifecycle'

export async function updateManagedMiodEnvironment(
  userDataPath: string,
  args: LifecycleArgs & {
    force?: boolean
    pastLiveTerminals?: MiodManagedPastLiveTerminals
    endInProcessTerminals?: boolean
  }
): Promise<MiodManagedDeployResult> {
  const { pastLiveTerminals } = args
  // Update anyway keeps Update's version admission even if a caller also passed force.
  const intent = args.force && !pastLiveTerminals ? 'force' : 'update'
  return await withManagedMiodLifecycle(userDataPath, args.selector, async (managed) => {
    const admitIntent = admitMiodRecordForIntent(intent, getAppEnvironment().getVersion())
    // Checked under the host fence: another desktop may have activated a build since the confirm.
    const admitRecord: NonNullable<MiodDeployOptions['admitRecord']> = pastLiveTerminals
      ? admitConfirmedIncumbent(admitIntent, pastLiveTerminals.incumbentVersion)
      : admitIntent
    // A confirmed uncounted census needs full force, which still requires proof no daemon is running.
    const force = managedMiodUpdateForce(args)
    const result = await runManagedMiodUpdate(
      userDataPath,
      managed,
      await resolveLinkedMiodContext(managed.environment, managed.deployment, args.signal),
      { signal: args.signal, force, admitRecord }
    )
    // A completed manual update clears automatic failure suppression; deferred attempts do not.
    if (result.outcome !== 'deferred') {
      clearMiodUpdateFailedThisLaunch({ kind: 'ssh', id: managed.deployment.sshTargetId })
    }
    return result
  })
}

export async function runManagedMiodUpdate(
  userDataPath: string,
  { environment, deployment }: Awaited<ReturnType<typeof requireManagedMiodEnvironment>>,
  context: MiodRemoteContext,
  args: {
    force?: MiodUpdateForce
    signal?: AbortSignal
    localMiodDir?: string
    admitRecord?: MiodDeployOptions['admitRecord']
  }
): Promise<MiodManagedDeployResult> {
  const { signal } = args
  // Windows can idle out a loopback WSL distro mid-upload; keep it running for this update.
  const hold = await holdWslForSshUpgrade(context, signal)
  try {
    signal?.throwIfAborted()
    const { countFirst, ...recount } = updateTerminalCounts((options) =>
      collectManagedTerminalCensus(
        userDataPath,
        environment,
        context.activationRecord,
        undefined,
        options
      )
    )
    const census = await countFirst()
    const localMiodDir =
      args.localMiodDir ?? (await materializeMiodArtifact(context.serverTarget, { signal }))
    const slot = managedMiodSlot(context, deployment.remotePort, signal)
    const result = await deployMiod({
      ...slot,
      localMiodDir,
      target: context.serverTarget,
      census,
      ...recount,
      censusRecord: context.activationRecord,
      force: args.force,
      appVersion: getAppEnvironment().getVersion(),
      ...(args.admitRecord ? { admitRecord: args.admitRecord } : {})
    })
    if (result.outcome === 'installed-not-activated') {
      const deferral = {
        outcome: 'deferred' as const,
        candidateVersion: result.fullVersion,
        code: result.code,
        reason: result.reason,
        // Force may override policy deferrals, including a newer host build.
        forceable:
          isForceableMiodDeferral(result) || result.code === MIOD_ACTIVATION_POLICY_REFUSED_CODE
      }
      // Policy refusal is final for this host, not a transient update to retry.
      if (result.code !== MIOD_ACTIVATION_POLICY_REFUSED_CODE) {
        recordManagedMiodUpdateDeferral(environment.id, deferral, context.activationRecord)
      }
      await pruneSupersededMiodCandidates(slot, context.serverTarget, result.fullVersion)
      return deferral
    }
    clearManagedMiodUpdateDeferral(environment.id)
    const alreadyActive = result.outcome === 'already-active'
    const managed = { environmentId: environment.id, hostLabel: context.target.label }
    const started = alreadyActive && (await wakeAlreadyActiveMiod(slot, managed))
    const readiness = await probeManagedMiodReadiness(
      context,
      localMiodDir,
      result.fullVersion,
      signal
    )
    await pruneManagedMiodVersions({
      slot,
      serverTarget: context.serverTarget,
      activeVersion: result.fullVersion,
      readiness
    })
    const updated = await refreshMaintainedMiodPairing(userDataPath, environment.id, readiness)
    if (started || result.outcome !== 'already-active') {
      await followLaunchedServerPort(userDataPath, environment.id)
    }
    return {
      outcome: result.outcome === 'already-active' ? 'already-current' : 'updated',
      environment: redactRuntimeEnvironment(updated),
      activeVersion: result.fullVersion
    }
  } finally {
    hold?.release()
  }
}
