import type {
  RuntimeClientEvent,
  RuntimeClientEventStreamMessage
} from '../../../../../shared/remote-runtime/session-graph/runtime-client-events'
import type {
  PortForwardEntry,
  SshConnectionState,
  UnrestoredPortForward
} from '../../../../../shared/remote-runtime/ssh/ssh-types'
import type { RuntimeHostStatusSnapshot } from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'

type SshStateListener = (data: { targetId: string; state: SshConnectionState }) => void
type SshTargetRemovedListener = (data: { targetId: string }) => void
type SshCredentialRequestListener = (data: {
  requestId: string
  targetId: string
  kind: 'passphrase' | 'password' | 'keyboard-interactive'
  detail: string
  echo?: boolean
}) => void
type SshCredentialResolvedListener = (data: { requestId: string }) => void
type SshPortForwardsChangedListener = (data: {
  targetId: string
  forwards: PortForwardEntry[]
  unrestored?: UnrestoredPortForward[]
}) => void
type RuntimeEnvironmentStatusListener = (snapshot: RuntimeHostStatusSnapshot) => void

// How long after a dropped events stream before another subscribe is attempted.
const SSH_EVENTS_RESUBSCRIBE_DELAY_MS = 3_000

class WebSshEventFanout {
  private stateListeners = new Set<SshStateListener>()
  private removedListeners = new Set<SshTargetRemovedListener>()
  private credentialRequestListeners = new Set<SshCredentialRequestListener>()
  private credentialResolvedListeners = new Set<SshCredentialResolvedListener>()
  private portForwardsChangedListeners = new Set<SshPortForwardsChangedListener>()
  private runtimeEnvironmentStatusListeners = new Set<RuntimeEnvironmentStatusListener>()
  private subscribing: Promise<void> | null = null
  private subscribedEnvironmentId: string | null = null
  private resubscribeTimer: ReturnType<typeof setTimeout> | null = null

  private get listenerCount(): number {
    return (
      this.stateListeners.size +
      this.removedListeners.size +
      this.credentialRequestListeners.size +
      this.credentialResolvedListeners.size +
      this.portForwardsChangedListeners.size +
      this.runtimeEnvironmentStatusListeners.size
    )
  }

  onStateChanged = (callback: SshStateListener): (() => void) => {
    this.stateListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.stateListeners.delete(callback)
    }
  }

  onTargetRemoved = (callback: SshTargetRemovedListener): (() => void) => {
    this.removedListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.removedListeners.delete(callback)
    }
  }

  onCredentialRequest = (callback: SshCredentialRequestListener): (() => void) => {
    this.credentialRequestListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.credentialRequestListeners.delete(callback)
    }
  }

  onCredentialResolved = (callback: SshCredentialResolvedListener): (() => void) => {
    this.credentialResolvedListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.credentialResolvedListeners.delete(callback)
    }
  }

  onPortForwardsChanged = (callback: SshPortForwardsChangedListener): (() => void) => {
    this.portForwardsChangedListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.portForwardsChangedListeners.delete(callback)
    }
  }

  onRuntimeEnvironmentStatusChanged = (
    callback: RuntimeEnvironmentStatusListener
  ): (() => void) => {
    this.runtimeEnvironmentStatusListeners.add(callback)
    this.ensureSubscribed()
    return () => {
      this.runtimeEnvironmentStatusListeners.delete(callback)
    }
  }

  private emit(event: RuntimeClientEvent): void {
    if (event.type === 'sshStateChanged') {
      for (const listener of this.stateListeners) {
        listener({ targetId: event.targetId, state: event.state })
      }
      return
    }
    if (event.type === 'sshTargetRemoved') {
      for (const listener of this.removedListeners) {
        listener({ targetId: event.targetId })
      }
      return
    }
    if (event.type === 'sshCredentialRequest') {
      for (const listener of this.credentialRequestListeners) {
        listener({
          requestId: event.requestId,
          targetId: event.targetId,
          kind: event.kind,
          detail: event.detail,
          ...(event.echo === undefined ? {} : { echo: event.echo })
        })
      }
      return
    }
    if (event.type === 'sshCredentialResolved') {
      for (const listener of this.credentialResolvedListeners) {
        listener({ requestId: event.requestId })
      }
      return
    }
    if (event.type === 'sshPortForwardsChanged') {
      for (const listener of this.portForwardsChangedListeners) {
        listener({
          targetId: event.targetId,
          forwards: event.forwards,
          ...(event.unrestored === undefined ? {} : { unrestored: event.unrestored })
        })
      }
      return
    }
    if (event.type === 'runtimeEnvironmentStatusChanged') {
      for (const listener of this.runtimeEnvironmentStatusListeners) {
        listener(event.snapshot)
      }
    }
  }

  private ensureSubscribed(): void {
    if (this.listenerCount === 0 || this.subscribing) {
      return
    }
    const environment = requireActiveEnvironmentOrNull()
    if (!environment || this.subscribedEnvironmentId === environment.id) {
      return
    }
    this.subscribing = this.subscribe(environment.id)
      .then(() => {
        this.subscribedEnvironmentId = environment.id
      })
      .catch((error) => {
        console.warn('[web-ssh-events] subscription failed:', error)
      })
      .finally(() => {
        this.subscribing = null
      })
  }

  private scheduleResubscribe(environmentId: string): void {
    if (this.resubscribeTimer !== null || this.listenerCount === 0) {
      return
    }
    this.resubscribeTimer = setTimeout(() => {
      this.resubscribeTimer = null
      // A re-paired or disconnected environment must not inherit the old stream's listeners.
      if (requireActiveEnvironmentOrNull()?.id === environmentId) {
        this.ensureSubscribed()
      }
    }, SSH_EVENTS_RESUBSCRIBE_DELAY_MS)
  }

  private async subscribe(environmentId: string): Promise<void> {
    const handleStreamMessage = (response: RuntimeRpcResponse<unknown>): void => {
      if (!response.ok) {
        return
      }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the server stamps these messages; unknown-shaped events only fail the type guard below, never mutate state.
      const message = response.result as RuntimeClientEventStreamMessage
      if (message.type === 'ready') {
        // Replay retained state and open prompts; without it a reconnect loses the live picture.
        for (const sshState of message.snapshot?.sshStates ?? []) {
          this.emit({ type: 'sshStateChanged', targetId: sshState.targetId, state: sshState.state })
        }
        for (const request of message.snapshot?.sshCredentialRequests ?? []) {
          this.emit({ type: 'sshCredentialRequest', ...request })
        }
        return
      }
      if (message.type === 'end' || message.type === 'browserHostRequested') {
        return
      }
      this.emit(message)
    }
    await window.api.runtimeEnvironments.subscribe(
      {
        selector: environmentId,
        method: 'runtime.clientEvents.subscribe',
        timeoutMs: 15_000,
        background: true
      },
      {
        onResponse: handleStreamMessage,
        onError: (error) => {
          console.warn('[web-ssh-events] events stream error:', error)
        },
        onClose: () => {
          if (this.subscribedEnvironmentId === environmentId) {
            this.subscribedEnvironmentId = null
          }
          this.scheduleResubscribe(environmentId)
        }
      }
    )
  }
}

export const webSshEventFanout = new WebSshEventFanout()
