import { getUIZoomFactor } from '@/app-shell/chrome/ui-zoom'
import { isTauriNativeHost } from './tauri-native-host'

export type TauriNativeBrowserBounds = {
  x: number
  y: number
  width: number
  height: number
}

export type TauriNativeBrowserViewportMeasurement = {
  visible: boolean
  bounds: TauriNativeBrowserBounds | null
}

export type TauriNativeBrowserLayoutTarget = {
  browserPageId: string
  element: HTMLElement
  destroyed: boolean
  lastBounds: TauriNativeBrowserBounds | null
  lastVisible: boolean | null
}

// Native child HWNDs paint above DOM popups, so hide the child webview while an overlay intersects it.
const OCCLUDING_OVERLAY_SELECTOR = [
  '[data-radix-popper-content-wrapper]',
  '[data-slot="dialog-content"]',
  '[data-slot="alert-dialog-content"]',
  '[data-slot="sheet-content"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="context-menu-content"]',
  '[data-slot="popover-content"]',
  '[data-slot="select-content"]',
  '[role="dialog"]',
  '[role="alertdialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '[data-browser-find-bar]'
].join(', ')

function isElementRendered(element: HTMLElement): boolean {
  if (
    !element.isConnected ||
    element.style.display === 'none' ||
    element.style.visibility === 'hidden'
  ) {
    return false
  }
  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
  }
  return true
}

function readSafeZoomFactor(): number {
  try {
    const zoom = getUIZoomFactor()
    return Number.isFinite(zoom) && zoom > 0 ? zoom : 1
  } catch {
    return 1
  }
}

function isOccludedByFloatingOverlay(element: HTMLElement, rect: DOMRect): boolean {
  const overlays = element.ownerDocument.querySelectorAll(OCCLUDING_OVERLAY_SELECTOR)
  for (const overlay of overlays) {
    if (!(overlay instanceof HTMLElement)) {
      continue
    }
    if (overlay.contains(element) || element.contains(overlay) || !isElementRendered(overlay)) {
      continue
    }
    const overlayRect = overlay.getBoundingClientRect()
    if (overlayRect.width <= 0 || overlayRect.height <= 0) {
      continue
    }
    if (
      overlayRect.left < rect.right &&
      overlayRect.right > rect.left &&
      overlayRect.top < rect.bottom &&
      overlayRect.bottom > rect.top
    ) {
      return true
    }
  }
  return false
}

export function readFallbackPageBounds(element: HTMLElement): TauriNativeBrowserBounds {
  const rect = element.getBoundingClientRect()
  return {
    x: Math.max(0, rect.left),
    y: Math.max(0, rect.top),
    width: Math.max(1, rect.width),
    height: Math.max(1, rect.height)
  }
}

export function measureTauriNativeBrowserViewport(
  element: HTMLElement
): TauriNativeBrowserViewportMeasurement {
  const rendered = isElementRendered(element)
  const rect = element.getBoundingClientRect()
  if (rect.width < 1 || rect.height < 1) {
    return { visible: false, bounds: null }
  }
  const zoom = readSafeZoomFactor()
  const bounds: TauriNativeBrowserBounds = {
    x: Math.max(0, Math.round(rect.left * zoom)),
    y: Math.max(0, Math.round(rect.top * zoom)),
    width: Math.max(1, Math.round(rect.width * zoom)),
    height: Math.max(1, Math.round(rect.height * zoom))
  }
  if (!rendered || isOccludedByFloatingOverlay(element, rect)) {
    return { visible: false, bounds }
  }
  return { visible: true, bounds }
}

function boundsEqual(
  a: TauriNativeBrowserBounds | null,
  b: TauriNativeBrowserBounds | null
): boolean {
  return (
    a === b ||
    (Boolean(a && b) &&
      a!.x === b!.x &&
      a!.y === b!.y &&
      a!.width === b!.width &&
      a!.height === b!.height)
  )
}

export function syncTauriNativeBrowserViewportLayout(
  page: TauriNativeBrowserLayoutTarget,
  invokeCommand: (command: string, args: Record<string, unknown>) => Promise<unknown>
): void {
  if (page.destroyed) {
    return
  }
  const { visible, bounds } = measureTauriNativeBrowserViewport(page.element)
  const boundsChanged = bounds !== null && !boundsEqual(page.lastBounds, bounds)
  const visibleChanged = visible !== page.lastVisible
  if (!boundsChanged && !visibleChanged) {
    return
  }
  const sendBounds = (): void => {
    if (boundsChanged && bounds) {
      page.lastBounds = bounds
      void invokeCommand('mio_browser_set_bounds', {
        browserPageId: page.browserPageId,
        bounds
      }).catch(() => {})
    }
  }
  const sendVisible = (nextVisible: boolean): void => {
    if (visibleChanged) {
      page.lastVisible = nextVisible
      void invokeCommand('mio_browser_set_visible', {
        browserPageId: page.browserPageId,
        visible: nextVisible
      }).catch(() => {})
    }
  }
  // Hide before moving; move before showing so WebView2 never flashes stale bounds.
  if (visible) {
    sendBounds()
    sendVisible(true)
  } else {
    sendVisible(false)
    sendBounds()
  }
}

const containerSyncCleanups = new Map<string, () => void>()

export function disposeTauriNativeBrowserContainer(browserPageId: string): void {
  containerSyncCleanups.get(browserPageId)?.()
  containerSyncCleanups.delete(browserPageId)
}

export function attachTauriNativeBrowserContainer(
  browserPageId: string,
  container: HTMLElement,
  registerPositionSync: (sync: () => void) => () => void,
  sync: () => void
): void {
  if (!isTauriNativeHost()) {
    return
  }
  disposeTauriNativeBrowserContainer(browserPageId)
  containerSyncCleanups.set(
    browserPageId,
    observeTauriNativeBrowserContainer(container, registerPositionSync, sync)
  )
}

export function observeTauriNativeBrowserContainer(
  container: HTMLElement,
  registerPositionSync: (sync: () => void) => () => void,
  sync: () => void
): () => void {
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
  observer?.observe(container)
  const releasePositionSync = registerPositionSync(sync)
  return () => {
    releasePositionSync()
    observer?.disconnect()
  }
}
