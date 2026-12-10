// Share host completion/prompt edges per target without snapshots, buffers or reconnect catch-up. Status feed retains state; this feed intentionally loses outage edges. Retention would create unread obligations with nothing to retire them and relight already-read work.

import type { AgentSessionTurnCompletionEvent } from '../../../../../shared/agent-session/view/agent-session-turn-completion-wire'
import type { AgentSessionAttentionEdge } from '../../../../../shared/agent-session/view/agent-session-attention'
import { AGENT_SESSION_TURN_COMPLETION_RUNTIME_CAPABILITY } from '../../../../../shared/agent-session/view/agent-session-attention-capabilities'
import { runtimeEnvironmentSupportsCapability } from '../../rpc/compatibility/runtime-capability-proof'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { subscribeStructuredAgentSessionTurnCompletions } from '../requests/structured-agent-session-subscriptions'
import { createStructuredAgentSessionFeedConnection } from './structured-agent-session-feed-connection'

export type StructuredAgentSessionTurnCompletionListener = (edge: AgentSessionAttentionEdge) => void

export type StructuredAgentSessionTurnCompletionFeedOwner = {
  activate: () => () => void
  subscribe: (listener: StructuredAgentSessionTurnCompletionListener) => () => void
}

/** `stop` is the map's own teardown, not part of the owner contract callers hold. */
type OwnedTurnCompletionFeed = StructuredAgentSessionTurnCompletionFeedOwner & { stop: () => void }

const owners = new Map<string, OwnedTurnCompletionFeed>()

export function structuredAgentSessionTurnCompletionFeedKey(target: RuntimeClientTarget): string {
  return target.kind === 'local' ? 'local' : `environment:${target.environmentId}`
}

function createOwner(target: RuntimeClientTarget, key: string): OwnedTurnCompletionFeed {
  const listeners = new Map<StructuredAgentSessionTurnCompletionListener, symbol>()
  const activations = new Set<symbol>()
  // Pending probes, opens and retries belong to this epoch until deferred stop runs.
  let live = false
  let pendingFlush = false

  const deliver = (edge: AgentSessionAttentionEdge): void => {
    // A copy, so a listener that unsubscribes mid-fanout does not skip its neighbour.
    for (const listener of Array.from(listeners.keys())) {
      try {
        listener(edge)
      } catch (error) {
        console.warn('[structured-session-completion] listener failed', error)
      }
    }
  }
  const connection = createStructuredAgentSessionFeedConnection(target, {
    isLive: () => live,
    open,
    subscribe: subscribeStructuredAgentSessionTurnCompletions,
    onEvent: (event: AgentSessionTurnCompletionEvent) => {
      connection.resetBackoff()
      // An arm this build cannot name is dropped, not handed on half-read.
      if (activations.size > 0 && (event.type === 'completion' || event.type === 'prompt')) {
        deliver(event)
      }
    }
  })
  function open(): void {
    const candidate = connection.begin()
    if (target.kind !== 'environment') {
      // A local host is this build; only a remote one can predate the method.
      connection.subscribe(candidate)
      return
    }
    const environmentId = target.environmentId
    void runtimeEnvironmentSupportsCapability(
      environmentId,
      AGENT_SESSION_TURN_COMPLETION_RUNTIME_CAPABILITY
    )
      .then((supported) => {
        if (!connection.active(candidate)) {
          return
        }
        // Unsupported methods stop permanently; failed probes remain retryable to avoid endless relay probing.
        if (supported) {
          connection.subscribe(candidate)
          return
        }
        console.warn(
          '[structured-session-completion] host too old for the turn-completion feed',
          environmentId
        )
      })
      .catch(() => connection.lose(candidate))
  }
  const stop = (): void => {
    live = false
    connection.stop()
  }

  const flush = (): void => {
    if (pendingFlush) {
      return
    }
    pendingFlush = true
    queueMicrotask(() => {
      pendingFlush = false
      if (owners.get(key) !== owner) {
        return
      }
      if (activations.size === 0) {
        stop()
      }
      if (activations.size === 0 && listeners.size === 0) {
        owners.delete(key)
      }
    })
  }
  const owner: OwnedTurnCompletionFeed = {
    activate: () => {
      const token = Symbol('turn-completion-feed')
      activations.add(token)
      if (!live) {
        live = true
        open()
      }
      return () => {
        if (activations.delete(token) && activations.size === 0) {
          flush()
        }
      }
    },
    subscribe: (listener) => {
      const registration = listeners.get(listener) ?? Symbol('turn-completion-listener')
      listeners.set(listener, registration)
      return () => {
        if (listeners.get(listener) !== registration) {
          return
        }
        listeners.delete(listener)
        flush()
      }
    },
    stop: () => {
      stop()
      listeners.clear()
      activations.clear()
      pendingFlush = false
    }
  }
  return owner
}

export function getStructuredAgentSessionTurnCompletionFeed(
  target: RuntimeClientTarget
): StructuredAgentSessionTurnCompletionFeedOwner {
  const key = structuredAgentSessionTurnCompletionFeedKey(target)
  const acquire = (): OwnedTurnCompletionFeed => {
    let owner = owners.get(key)
    if (!owner) {
      owner = createOwner(target, key)
      owners.set(key, owner)
    }
    return owner
  }
  return {
    activate: () => acquire().activate(),
    subscribe: (listener) => acquire().subscribe(listener)
  }
}
