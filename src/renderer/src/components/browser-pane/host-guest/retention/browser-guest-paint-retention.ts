import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../../../store/index'
import { useBrowserMobileDriverForAny } from '../../../../runtime/browser/ownership/browser-mobile-driver-state'
import { useBrowserRemoteViewerForAny } from '../../../../runtime/browser/ownership/browser-remote-viewer-state'
import { useBrowserAutomationVisibilityForAny } from './browser-automation-visibility'

// Every ancestor must avoid display:none for retained guests; a pane cannot override hidden parents to keep mobile/agent/paired screencasts producing frames.

type BrowserTabPageIdSource = {
  id: string
  activePageId?: string | null
  pageIds?: readonly string[] | null
}

// Why: a stable identity keeps the disabled branch from re-running downstream shallow compares.
const NO_BROWSER_PAGE_IDS: readonly string[] = []

export function collectBrowserPageIds(
  tabs: readonly BrowserTabPageIdSource[] | null | undefined
): readonly string[] {
  // Why the early return: no browser tabs is the common case, and this runs on every store write.
  if (!tabs || tabs.length === 0) {
    return NO_BROWSER_PAGE_IDS
  }
  return tabs.flatMap((tab) =>
    tab.pageIds && tab.pageIds.length > 0 ? tab.pageIds : [tab.activePageId ?? tab.id]
  )
}
export function useWorktreeBrowserPageIds(worktreeId: string): readonly string[] {
  return useAppStore(
    useShallow((state) => collectBrowserPageIds(state.browserTabsByWorktree[worktreeId]))
  )
}

export function useBrowserGuestPaintRetention(browserPageIds: readonly string[]): boolean {
  const hasAutomationVisibleBrowser = useBrowserAutomationVisibilityForAny(browserPageIds)
  const hasMobileDrivenBrowser = useBrowserMobileDriverForAny(browserPageIds)
  const hasRemotelyViewedBrowser = useBrowserRemoteViewerForAny(browserPageIds)
  return hasAutomationVisibleBrowser || hasMobileDrivenBrowser || hasRemotelyViewedBrowser
}

// Scan only for hidden callers. Include automation bootstrap: mobile driving starts after guest registration, so driver-only gating would deadlock a cold phone screencast.
export function useAnyBrowserGuestNeedsPaint(enabled: boolean): boolean {
  const browserPageIds = useAppStore(
    useShallow((state) => {
      if (!enabled) {
        return NO_BROWSER_PAGE_IDS
      }
      const ids: string[] = []
      for (const tabs of Object.values(state.browserTabsByWorktree)) {
        if (!tabs || tabs.length === 0) {
          continue
        }
        for (const tab of tabs) {
          if (tab.pageIds && tab.pageIds.length > 0) {
            ids.push(...tab.pageIds)
          } else {
            ids.push(tab.activePageId ?? tab.id)
          }
        }
      }
      return ids.length > 0 ? ids : NO_BROWSER_PAGE_IDS
    })
  )
  return useBrowserGuestPaintRetention(browserPageIds)
}
