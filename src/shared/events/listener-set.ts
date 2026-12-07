export function subscribeToListeners<Listener>(
  listeners: Set<Listener>,
  listener: Listener
): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function createListenerSubscription<Listener>(
  listeners: Set<Listener>
): (listener: Listener) => () => void {
  return (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }
}

export function createVoidListenerSubscription<Listener>(
  listeners: Set<Listener>
): (listener: Listener) => () => void {
  return (listener) => subscribeToListeners(listeners, listener)
}
