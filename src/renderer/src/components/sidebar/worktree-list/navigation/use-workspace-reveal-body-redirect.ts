import { useEffect, useRef } from 'react'
import { useAppStore } from '@/store/index'
import {
  SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT,
  type ScrollToCurrentWorkspaceRevealRequestDetail
} from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { readSidebarRevealTarget } from '../../sidebar-reveal-target-state'

/** Switch to Worktrees for an explicit reveal and replay after its listener mounts. */
export function useWorkspaceRevealBodyRedirect(
  worktreeListHidden: boolean,
  standaloneBots: boolean
): void {
  const pendingDetailRef = useRef<{ detail: unknown } | null>(null)
  const setSidebarBody = useAppStore((s) => s.setSidebarBody)

  useEffect(() => {
    if (!worktreeListHidden) {
      return
    }
    const onRequest = (event: Event): void => {
      const detail =
        event instanceof CustomEvent
          ? (event.detail as ScrollToCurrentWorkspaceRevealRequestDetail | undefined)
          : undefined
      if (
        standaloneBots &&
        detail?.target?.type !== 'sidebar-row' &&
        readSidebarRevealTarget().section === 'bots'
      ) {
        return
      }
      pendingDetailRef.current = { detail }
      setSidebarBody('workspaces')
    }
    window.addEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, onRequest)
    return () => {
      window.removeEventListener(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, onRequest)
    }
  }, [worktreeListHidden, setSidebarBody, standaloneBots])

  useEffect(() => {
    if (worktreeListHidden) {
      return
    }
    const pending = pendingDetailRef.current
    if (!pending) {
      return
    }
    pendingDetailRef.current = null
    // Child list effects install its listener before this parent effect replays the request.
    window.dispatchEvent(
      new CustomEvent(SCROLL_TO_CURRENT_WORKSPACE_REVEAL_REQUEST_EVENT, { detail: pending.detail })
    )
  }, [worktreeListHidden])
}
