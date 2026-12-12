import { isOwnedSshTargetId } from '../../../shared/execution-host/execution-host'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import { normalizeSshTarget } from '../../persistence/leasing-ssh-ptys/ssh-normalization'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'

function sshEndpointKey(target: Pick<SshTarget, 'host' | 'port' | 'username'>): string {
  return `${target.host.trim().toLowerCase()}:${target.port}:${target.username.trim()}`
}

function stripTransientSshFields(target: SshTarget): SshTarget {
  const {
    resumeConnection: _resumeConnection,
    miodProvisioning: _miodProvisioning,
    remoteRuntimeResolution: _remoteRuntimeResolution,
    managedServerUnavailable: _managedServerUnavailable,
    managedServerUpdateFailure: _managedServerUpdateFailure,
    managedServerRemoved: _managedServerRemoved,
    ...rest
  } = target
  void _resumeConnection
  void _miodProvisioning
  void _remoteRuntimeResolution
  void _managedServerUnavailable
  void _managedServerUpdateFailure
  void _managedServerRemoved
  return rest
}

export function importOrcaSshTargets(
  store: RuntimeStore,
  targets: readonly SshTarget[],
  deletedAliases: readonly string[]
): { imported: number; skippedExisting: number } {
  const existing = store.getSshTargets?.() ?? []
  const existingIds = new Set(existing.map((target) => target.id))
  const existingEndpoints = new Set(existing.map((target) => sshEndpointKey(target)))
  let imported = 0
  let skippedExisting = 0

  for (const rawTarget of targets) {
    if (isOwnedSshTargetId(rawTarget.id)) {
      continue
    }
    const normalized = stripTransientSshFields(normalizeSshTarget(rawTarget))
    const endpoint = sshEndpointKey(normalized)
    if (existingIds.has(normalized.id) || existingEndpoints.has(endpoint)) {
      skippedExisting += 1
      continue
    }
    store.addSshTarget?.(normalized)
    existingIds.add(normalized.id)
    existingEndpoints.add(endpoint)
    imported += 1
  }

  const existingAliases = new Set(store.getDeletedSshConfigAliases?.() ?? [])
  for (const alias of deletedAliases) {
    if (alias && !existingAliases.has(alias)) {
      store.addDeletedSshConfigAlias?.(alias)
      existingAliases.add(alias)
    }
  }

  return { imported, skippedExisting }
}
