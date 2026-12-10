import type { BrowserLoadStallEvent } from '../../../../../shared/browser/guest-lifecycle/browser-guest-events'

// One subscription for the app, so a pane that remounts mid-stall still knows its load is stuck.
const stalls = new Map<
  string,
  { webContentsId: number; stall: NonNullable<BrowserLoadStallEvent['stall']> }
>()
const listenersByPage = new Map<string, Set<() => void>>()
let stopListening: (() => void) | null = null

/** Started at app launch: retained pages can stall before any browser pane mounts. */
export function listenForBrowserLoadStalls(): () => void {
  stopListening ??= window.api?.browser?.onLoadStall?.(applyLoadStallEvent) ?? (() => {})
  return () => {
    stopListening?.()
    stopListening = null
    // Clears sent while unsubscribed would be missed; drop every cached stall rather than keep it.
    const pages = [...stalls.keys()]
    stalls.clear()
    for (const browserPageId of pages) {
      for (const notify of listenersByPage.get(browserPageId) ?? []) {
        notify()
      }
    }
  }
}

function applyLoadStallEvent(event: BrowserLoadStallEvent): void {
  if (event.stall) {
    stalls.set(event.browserPageId, { webContentsId: event.webContentsId, stall: event.stall })
  } else if (stalls.get(event.browserPageId)?.webContentsId === event.webContentsId) {
    stalls.delete(event.browserPageId)
  } else {
    // A replaced guest's clear must not remove its successor's stall.
    return
  }
  for (const notify of listenersByPage.get(event.browserPageId) ?? []) {
    notify()
  }
}
