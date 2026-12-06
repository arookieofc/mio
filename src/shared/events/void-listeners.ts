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

  function subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return { listeners, notify, subscribe }
}
