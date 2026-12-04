import { trackSidebarLiveWidth } from '../../chrome/sidebar-live-width'

const MIN_DOCKED_BOARD_WIDTH = 320
const BOARD_CENTER_WIDTH = '--workspace-board-center-width'

/** Board sheets start at the workspace sidebar; this tracks the space available in the center column. */
export function trackWorkspaceBoardBounds(element: HTMLElement | null): (() => void) | undefined {
  if (!element) {
    return
  }

  const stopTrackingSidebar = trackSidebarLiveWidth(element)
  const workspace = element.ownerDocument.querySelector('[data-workspace-shell-content]')
  if (!workspace) {
    return stopTrackingSidebar
  }

  let lastWidth: string | null = null
  // Why: ResizeObserver's initial delivery runs before first paint, so no synchronous sync is needed.
  const observer = new ResizeObserver(() => {
    const next = `${workspace.getBoundingClientRect().width}px`
    if (next === lastWidth) {
      return
    }
    lastWidth = next
    element.style.setProperty(BOARD_CENTER_WIDTH, next)
  })
  observer.observe(workspace)
  return () => {
    observer.disconnect()
    stopTrackingSidebar?.()
  }
}

/** Fits the sheet to the center column; without it the width falls back to the viewport. */
export function workspaceBoardSheetWidth(inset: string): string {
  return `min(max(var(${BOARD_CENTER_WIDTH}, 100vw), ${MIN_DOCKED_BOARD_WIDTH}px), 100vw - ${inset}, 1294px)`
}
