import { subscribeToListeners } from './listener-set'

export function createVoidListeners(): {
  listeners: Set<() => void>
  notify: () => void
  subscribe: (listener: () => void) => () => void
} {
  const listeners = new Set<() => void>()

  function notify(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  return { listeners, notify, subscribe: (listener) => subscribeToListeners(listeners, listener) }
}
