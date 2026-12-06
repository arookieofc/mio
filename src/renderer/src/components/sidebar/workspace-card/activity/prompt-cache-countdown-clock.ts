import { useSyncExternalStore } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'

type Listener = () => void

let currentNow = Date.now()
let stopVisibilityInterval: (() => void) | null = null
const listeners = new Set<Listener>()

function publishTick(): void {
  currentNow = Date.now()
  for (const listener of listeners) {
    listener()
  }
}

function startClock(): void {
  if (stopVisibilityInterval !== null) {
    return
  }
  stopVisibilityInterval = installWindowVisibilityInterval({
    run: publishTick,
    intervalMs: 1000
  })
}

function stopClock(): void {
  stopVisibilityInterval?.()
  stopVisibilityInterval = null
}

export function subscribePromptCacheCountdownClock(listener: Listener): () => void {
  listeners.add(listener)
  // Refresh on subscribe so a visible countdown never starts from a stale idle timestamp.
  currentNow = Date.now()
  listener()
  startClock()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      stopClock()
    }
  }
}

function getPromptCacheCountdownNow(): number {
  return currentNow
}

function subscribeInactivePromptCacheCountdown(): () => void {
  return () => {}
}

function getInactivePromptCacheCountdownNow(): number {
  return 0
}

export function usePromptCacheCountdownNow(active: boolean): number {
  return useSyncExternalStore(
    active ? subscribePromptCacheCountdownClock : subscribeInactivePromptCacheCountdown,
    active ? getPromptCacheCountdownNow : getInactivePromptCacheCountdownNow,
    active ? getPromptCacheCountdownNow : getInactivePromptCacheCountdownNow
  )
}
