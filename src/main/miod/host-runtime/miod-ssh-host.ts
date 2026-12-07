import type { SshConnectionState } from '../../../shared/remote-runtime/ssh/ssh-types'
import { isOwnedSshTargetId } from '../../../shared/execution-host/execution-host'
import type { BackendServiceCleanup } from '../../backend/service-composition'
import type { Store } from '../../persistence/loading-store/store'
import type { MioRuntimeService } from '../../runtime/mio-runtime'
import { clearSshCredentialDeclined } from '../../ssh/authentication/ssh-credential-decline'
import { SshConnectionManager } from '../../ssh/connection/ssh-connection-manager'
import {
  clearSshUserDisconnected,
  markSshUserDisconnected
} from '../../ssh/connection/ssh-user-disconnect'
import {
  installSshRuntimeCredentialBridge,
  requestSshRuntimeCredential
} from '../../ssh/ssh-runtime-credential-bridge'
import { SshConnectionStore } from '../../ssh/targets/ssh-connection-store'
import { installMiodSshPortForwards } from './miod-ssh-port-forwards'
import {
  getSshTargetRegistryStore,
  setSshConnectionManagerResolver,
  setSshTargetMutations,
  setSshTargetRegistryHandlers,
  setSshTargetRegistryStore
} from '../../ssh/targets/ssh-target-registry'
import { isRuntimeOwnedSshTarget } from '../../ssh/targets/ssh-target-runtime-ownership'

function shouldPublishSshTargetState(sshStore: SshConnectionStore, targetId: string): boolean {
  const target = sshStore.getTarget(targetId)
  return !isOwnedSshTargetId(targetId) && !(target && isRuntimeOwnedSshTarget(target))
}

/** Wires headless SSH target persistence, transport management, and RPC credential bridging into miod. */
export function startMiodSshHost(args: {
  runtime: MioRuntimeService
  store: Store
  registerCleanup: (cleanup: BackendServiceCleanup) => void
}): void {
  if (getSshTargetRegistryStore()) {
    throw new Error('SSH host ownership is already registered')
  }

  const { runtime, store, registerCleanup } = args
  const sshStore = new SshConnectionStore(store)
  installSshRuntimeCredentialBridge(runtime, registerCleanup)

  const connectInFlight = new Map<string, Promise<SshConnectionState>>()
  let portForwards: ReturnType<typeof installMiodSshPortForwards> | null = null
  const manager = new SshConnectionManager({
    onStateChange: (targetId, state) => {
      if (!shouldPublishSshTargetState(sshStore, targetId)) {
        runtime.invalidateSshWorktreeScanCache(targetId)
        return
      }
      runtime.notifySshStateChanged(targetId, state)
      portForwards?.handleStateChange(targetId, state)
    },
    onCredentialRequest: (targetId, kind, detail, echo, signal) =>
      requestSshRuntimeCredential(targetId, kind, detail, echo, signal)
  })
  portForwards = installMiodSshPortForwards({
    runtime,
    sshStore,
    manager,
    shouldPublish: (targetId) => shouldPublishSshTargetState(sshStore, targetId)
  })

  setSshTargetRegistryStore(sshStore)
  setSshConnectionManagerResolver(() => manager)
  setSshTargetRegistryHandlers({
    connect: async (targetId, options) => {
      const target = sshStore.getTarget(targetId)
      if (!target) {
        throw new Error(`SSH target "${targetId}" not found`)
      }
      if (options?.automatic !== true) {
        clearSshCredentialDeclined(targetId)
        clearSshUserDisconnected(targetId)
      }
      const existing = connectInFlight.get(targetId)
      if (existing) {
        return existing
      }
      const promise = (async (): Promise<SshConnectionState> => {
        await manager.connect(target)
        return (
          manager.getState(targetId) ?? {
            targetId,
            status: 'connected',
            error: null,
            reconnectAttempt: 0
          }
        )
      })()
      connectInFlight.set(targetId, promise)
      try {
        return await promise
      } finally {
        if (connectInFlight.get(targetId) === promise) {
          connectInFlight.delete(targetId)
        }
      }
    },
    getState: (targetId) => manager.getState(targetId) ?? undefined,
    disconnect: async (targetId) => {
      markSshUserDisconnected(targetId)
      clearSshCredentialDeclined(targetId)
      connectInFlight.delete(targetId)
      const hadConnection = manager.getConnection(targetId) !== undefined
      await manager.disconnect(targetId)
      if (!hadConnection && shouldPublishSshTargetState(sshStore, targetId)) {
        runtime.notifySshStateChanged(targetId, {
          targetId,
          status: 'disconnected',
          error: null,
          reconnectAttempt: 0
        })
      }
    }
  })
  setSshTargetMutations({
    add: (target) => {
      const added = sshStore.addTarget({ ...target, source: 'manual' })
      const repoReadoptions = sshStore.lastRepoReadoptions
      sshStore.lastRepoReadoptions = []
      return { target: added, repoReadoptions }
    },
    update: (targetId, updates) => {
      clearSshCredentialDeclined(targetId)
      return sshStore.updateTarget(targetId, { ...updates, source: 'manual' })
    },
    remove: async (targetId) => {
      connectInFlight.delete(targetId)
      clearSshCredentialDeclined(targetId)
      clearSshUserDisconnected(targetId)
      await portForwards?.removeTarget(targetId)
      await manager.disconnect(targetId)
      sshStore.removeTarget(targetId)
    }
  })

  registerCleanup(async () => {
    connectInFlight.clear()
    await portForwards?.cleanup()
    await manager.disconnectAll()
    setSshConnectionManagerResolver(null)
    setSshTargetRegistryHandlers({ connect: null, getState: null, disconnect: null })
    setSshTargetMutations(null)
    setSshTargetRegistryStore(null)
  })
}
