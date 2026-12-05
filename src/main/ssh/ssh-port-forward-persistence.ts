import type { SshConnectionManager } from './connection/ssh-connection-manager'
import type { SshConnectionStore } from './targets/ssh-connection-store'
import type { SshPortForwardManager } from './port-forwarding/ssh-port-forward'
import type { SavedPortForward } from '../../shared/remote-runtime/ssh/ssh-types'

type PortForwardPersistenceDependencies = {
  store: Pick<SshConnectionStore, 'getTarget' | 'updateTarget'>
  connectionManager: Pick<SshConnectionManager, 'getConnection'>
  portForwardManager: SshPortForwardManager
}

function forwardKey(forward: SavedPortForward): string {
  return `${forward.localPort}:${forward.remoteHost}:${forward.remotePort}`
}

function savedForwardFromEntry(entry: SavedPortForward): SavedPortForward {
  return {
    localPort: entry.localPort,
    remoteHost: entry.remoteHost,
    remotePort: entry.remotePort,
    ...(entry.label === undefined ? {} : { label: entry.label })
  }
}

/** Persists the forwards that are currently live for one target. */
export function persistSshPortForwards(
  dependencies: PortForwardPersistenceDependencies,
  targetId: string
): void {
  const saved = dependencies.portForwardManager
    .listForwards(targetId)
    .map((entry) => savedForwardFromEntry(entry))
  dependencies.store.updateTarget(targetId, {
    portForwards: saved.length > 0 ? saved : undefined
  })
}

/** Keeps failed restores in the profile so a later reconnect can retry them. */
export function persistSshPortForwardsWithUnrestored(
  dependencies: PortForwardPersistenceDependencies,
  targetId: string
): void {
  const active = dependencies.portForwardManager.listForwards(targetId)
  const activeKeys = new Set(active.map(forwardKey))
  const existing = dependencies.store.getTarget(targetId)?.portForwards ?? []
  const saved: SavedPortForward[] = [
    ...active.map((entry) => savedForwardFromEntry(entry)),
    ...existing.filter((entry) => !activeKeys.has(forwardKey(entry)))
  ]
  dependencies.store.updateTarget(targetId, {
    portForwards: saved.length > 0 ? saved : undefined
  })
}
