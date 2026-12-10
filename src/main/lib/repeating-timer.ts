export type RepeatingTimerHandle = {
  stop: () => void
  unref: () => RepeatingTimerHandle
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    'then' in value &&
    typeof value.then === 'function'
  )
}

/**
 * Serial self-rescheduling timer backed by `setTimeout`.
 * Never overlaps async ticks (the next delay starts only after `task` settles)
 * and supports `unref()` so idle background timers never pin shutdown.
 */
export function startRepeatingTimer(
  task: () => unknown,
  intervalMs: number,
  options?: { unref?: boolean }
): RepeatingTimerHandle {
  let stopped = false
  let unrefed = options?.unref === true
  let timer: ReturnType<typeof setTimeout> | null = null

  const schedule = (): void => {
    if (stopped) {
      return
    }
    timer = setTimeout(() => {
      timer = null
      if (stopped) {
        return
      }
      const result = task()
      if (isPromiseLike(result)) {
        void result.then(
          () => schedule(),
          () => schedule()
        )
        return
      }
      schedule()
    }, intervalMs)
    if (unrefed) {
      timer.unref?.()
    }
  }

  schedule()

  const handle: RepeatingTimerHandle = {
    stop() {
      stopped = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    },
    unref() {
      unrefed = true
      timer?.unref?.()
      return handle
    }
  }
  return handle
}
