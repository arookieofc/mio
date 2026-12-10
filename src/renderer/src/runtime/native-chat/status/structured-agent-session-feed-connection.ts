import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

type Subscription = { unsubscribe: () => void }

export function createStructuredAgentSessionFeedConnection<Event extends { type: string }>(
  target: RuntimeClientTarget,
  options: {
    isLive: () => boolean
    open: () => void
    subscribe: (
      target: RuntimeClientTarget,
      onEvent: (event: Event) => void,
      onError: (error: unknown) => void,
      onClose: () => void
    ) => Promise<Subscription>
    onEvent: (event: Event) => void
    onOpening?: () => void
    onLost?: () => void
  }
) {
  let generation = 0
  let handle: Subscription | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let reconnectAttempt = 0

  const active = (candidate: number): boolean => options.isLive() && candidate === generation
  const dropHandle = (): void => {
    handle?.unsubscribe()
    handle = null
  }
  const lose = (candidate: number): void => {
    if (candidate !== generation) {
      return
    }
    generation += 1
    options.onLost?.()
    dropHandle()
    const next = generation
    if (!active(next) || reconnectTimer) {
      return
    }
    const delay = Math.min(250 * 2 ** reconnectAttempt, 5_000)
    reconnectAttempt += 1
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      if (active(next)) {
        options.open()
      }
    }, delay)
  }
  return {
    active,
    lose,
    begin: () => {
      const candidate = ++generation
      options.onOpening?.()
      dropHandle()
      return candidate
    },
    subscribe: (candidate: number) => {
      const disconnected = (): void => {
        if (active(candidate)) {
          lose(candidate)
        }
      }
      void options
        .subscribe(
          target,
          (event) => {
            if (!active(candidate)) {
              return
            }
            if (event.type === 'end') {
              lose(candidate)
              return
            }
            options.onEvent(event)
          },
          disconnected,
          disconnected
        )
        .then((opened) => {
          if (active(candidate)) {
            handle = opened
          } else {
            opened.unsubscribe()
          }
        })
        .catch(() => lose(candidate))
    },
    resetBackoff: () => {
      reconnectAttempt = 0
    },
    stop: () => {
      generation += 1
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      dropHandle()
      reconnectAttempt = 0
    }
  }
}
