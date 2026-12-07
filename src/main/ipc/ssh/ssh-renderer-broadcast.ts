import type { SshPortForwardManager } from '../../ssh/port-forwarding/ssh-port-forward'
import type { SshConnectionState } from '../../../shared/remote-runtime/ssh/ssh-types'
import { isOwnedSshTargetId } from '../../../shared/execution-host/execution-host'
import {
  enrichSshForwardEntries,
  getWorktreeIdsForConnection
} from '../../ports/ssh-advertised-url-enrichment'
import { isRuntimeOwnedSshTarget } from '../../ssh/targets/ssh-target-runtime-ownership'
import { getSshProviderAuthority } from '../../ssh/connection/authority/ssh-provider-authority'
import { getSshHostServerStatus } from '../../ssh/host-server/ssh-host-server-status'
import { getSshTargetRegistryStore } from '../../ssh/targets/ssh-target-registry'
import {
  connectionManager,
  currentRuntime,
  persistedStore,
  portForwardManager
} from './ssh-ipc-context'
import { sshDesktopHost } from '../../ssh/application/ssh-desktop-host'
import { requestDesktopBrowserBridgeReconcile } from '../browser/desktop-browser-bridge-reconcile'
import { listUnrestoredPortForwards } from './ssh-port-forward-unrestored'

export function broadcastSshState(targetId: string, state: SshConnectionState): void {
  // The bridge serves claimed hosts, including owned ones whose state stays internal below.
  requestDesktopBrowserBridgeReconcile()
  const target = getSshTargetRegistryStore()?.getTarget(targetId)
  // Internal targets must not leak transport state into clients' persisted reconnect hints.
  if (isOwnedSshTargetId(targetId) || (target && isRuntimeOwnedSshTarget(target))) {
    currentRuntime?.invalidateSshWorktreeScanCache?.(targetId)
    return
  }
  const enrichedState = withSshRemotePlatform(targetId, state)
  sshDesktopHost().publish('ssh:state-changed', { targetId, state: enrichedState })
  // Paired clients lack local SSH IPC; publish runtime events to clear stale reconnect overlays.
  currentRuntime?.notifySshStateChanged?.(targetId, enrichedState)
}

function withSshRemotePlatform(targetId: string, state: SshConnectionState): SshConnectionState {
  const authority = getSshProviderAuthority(targetId)
  const managedServer = state.managedServer ?? getSshHostServerStatus(targetId)
  return {
    ...state,
    targetId,
    providerEpoch: authority.providerEpoch,
    connectionGeneration: authority.connectionGeneration,
    ...(managedServer ? { managedServer } : {})
  }
}

export function getPublicSshState(targetId: string): SshConnectionState | undefined {
  const state = connectionManager!.getState(targetId)
  return state ? withSshRemotePlatform(targetId, state) : undefined
}

export function broadcastPortForwards(targetId: string): void {
  // Enrichment walks every worktree; skip it when no window would receive it.
  if (!portForwardManager || !sshDesktopHost().hasDocument()) {
    return
  }
  sshDesktopHost().publish('ssh:port-forwards-changed', {
    targetId,
    forwards: listForwardsEnriched(targetId),
    unrestored: listUnrestoredPortForwards(targetId)
  })
}

function listForwardsEnriched(targetId: string): ReturnType<SshPortForwardManager['listForwards']> {
  const raw = portForwardManager?.listForwards(targetId) ?? []
  if (!persistedStore) {
    return raw
  }
  return enrichSshForwardEntries(raw, getWorktreeIdsForConnection(persistedStore, targetId))
}
