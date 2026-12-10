type EphemeralVmRuntimesChangedListener = () => void
const runtimesChangedListeners = new Set<EphemeralVmRuntimesChangedListener>()

export function notifyEphemeralVmRuntimesChanged(): void {
  for (const listener of runtimesChangedListeners) {
    try {
      listener()
    } catch {
      // A UI mirror must never fail a durable lifecycle write.
    }
  }
}
