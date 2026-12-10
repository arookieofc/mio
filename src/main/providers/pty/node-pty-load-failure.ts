import { createListenerSubscription } from '../../../shared/events/listener-set'

/** Told when node-pty fails to load in this process; miod drops its slot's startup qualification. */
const listeners = new Set<(error: unknown) => void>()

export const onNodePtyLoadFailure = createListenerSubscription(listeners)

export function reportNodePtyLoadFailure(error: unknown): void {
  for (const listener of listeners) {
    try {
      listener(error)
    } catch (listenerError) {
      console.warn('[pty] node-pty load-failure listener failed', listenerError)
    }
  }
}
