import { parseRoutableExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { EnvironmentPruneResult } from '../../../../shared/rpc-contract/host-management/environment-prune-params'
import { listEphemeralVmRuntimes } from '../../../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtime-store'
import type { RuntimeStore } from '../../../runtime/construction/runtime-store-contract'
import { getRuntimeEnvironmentStatusSnapshot } from '../connections/runtime-environment-request-connections'
import { forgetEnvironmentMetadata } from './runtime-environment-metadata-cleanup'
import { readSavedRuntimeEnvironmentIds } from './runtime-environment-saved-ids'

export type RuntimeEnvironmentPruneOptions = {
  dryRun?: boolean
  /** Clean just this environment, which `environment rm` has already deleted. */
  environmentId?: string
}

/** Drop `runtime:<id>` partitions whose environment is no longer saved, connected, or a managed VM. */
export async function pruneOrphanedRuntimeEnvironments(
  store: RuntimeStore,
  userDataPath: string,
  { dryRun = false, environmentId }: RuntimeEnvironmentPruneOptions = {}
): Promise<EnvironmentPruneResult> {
  const saved = await readSavedRuntimeEnvironmentIds(userDataPath)
  if (!saved) {
    return { dryRun, unverifiable: true, pruned: [] }
  }
  const managed = new Set(
    listEphemeralVmRuntimes(userDataPath).flatMap((runtime) =>
      runtime.runtimeEnvironmentId ? [runtime.runtimeEnvironmentId] : []
    )
  )
  const pruned: EnvironmentPruneResult['pruned'] = []
  for (const hostId of store.getWorkspaceSessionHostIds?.() ?? []) {
    const parsed = parseRoutableExecutionHostId(hostId)
    if (parsed?.kind !== 'runtime') {
      continue
    }
    // An explicit target is already proven removed; otherwise the environment must be an orphan.
    if (environmentId === undefined) {
      if (!isOrphanedEnvironment(parsed.environmentId, saved, managed)) {
        continue
      }
    } else if (parsed.environmentId !== environmentId) {
      continue
    }
    pruned.push({ hostId, environmentId: parsed.environmentId })
  }
  if (!dryRun) {
    for (const target of pruned) {
      store.removeWorkspaceSessionHost?.(target.hostId)
      store.setRemoteLayoutSnapshot?.(target.environmentId, null, 'now')
      store.setHostRepoCatalogSnapshot?.(target.environmentId, null)
      store.setPairedPortForwards?.(target.environmentId, null)
      await forgetEnvironmentMetadata(userDataPath, target.environmentId)
    }
    // The partition may be gone already while its files still hold entries.
    if (environmentId !== undefined && pruned.length === 0) {
      await forgetEnvironmentMetadata(userDataPath, environmentId)
    }
    if (pruned.length > 0) {
      await store.flushPendingOrThrowAsync?.({ drainToStableGeneration: false })
    }
  }
  return { dryRun, unverifiable: false, pruned }
}

function isOrphanedEnvironment(
  environmentId: string,
  saved: ReadonlySet<string>,
  managed: ReadonlySet<string>
): boolean {
  return (
    !saved.has(environmentId) &&
    !managed.has(environmentId) &&
    getRuntimeEnvironmentStatusSnapshot(environmentId) === null
  )
}
