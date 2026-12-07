import { parseRoutableExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { readNodeFileWithinLimit } from '../../../../shared/file-content/node-bounded-file-reader'
import type { EnvironmentPruneResult } from '../../../../shared/rpc-contract/host-management/environment-prune-params'
import {
  getEphemeralVmRuntimeStorePath,
  MAX_EPHEMERAL_VM_RUNTIME_STORE_FILE_BYTES
} from '../../../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtime-store'
import { getEphemeralVmWriteAheadRuntimeStorePath } from '../../../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtime-write-ahead-store'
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
  const [saved, managed] = await Promise.all([
    readSavedRuntimeEnvironmentIds(userDataPath),
    environmentId === undefined
      ? readManagedEphemeralVmEnvironmentIds(userDataPath)
      : new Set<string>()
  ])
  if (!saved || !managed) {
    return { dryRun, unverifiable: true, pruned: [] }
  }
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
      store.pruneRuntimeWorkspaceSessionHost?.(target.hostId)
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

async function readManagedEphemeralVmEnvironmentIds(
  userDataPath: string
): Promise<Set<string> | null> {
  const environmentIds = new Set<string>()
  for (const filePath of [
    getEphemeralVmRuntimeStorePath(userDataPath),
    getEphemeralVmWriteAheadRuntimeStorePath(userDataPath)
  ]) {
    let raw: string
    try {
      raw = (
        await readNodeFileWithinLimit(filePath, MAX_EPHEMERAL_VM_RUNTIME_STORE_FILE_BYTES)
      ).buffer.toString('utf8')
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        continue
      }
      return null
    }
    try {
      const parsed: unknown = JSON.parse(raw)
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        !('runtimes' in parsed) ||
        !Array.isArray(parsed.runtimes)
      ) {
        return null
      }
      for (const entry of parsed.runtimes) {
        if (typeof entry !== 'object' || entry === null) {
          return null
        }
        if (
          'runtimeEnvironmentId' in entry &&
          typeof entry.runtimeEnvironmentId === 'string' &&
          entry.runtimeEnvironmentId.length > 0
        ) {
          environmentIds.add(entry.runtimeEnvironmentId)
        }
      }
    } catch {
      return null
    }
  }
  return environmentIds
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
