import type { BrowserWebviewElement } from '../../../../../../shared/desktop-api/browser-webview-element'
import '../../../../../../shared/mio-profiles/constants'
import { MIO_BROWSER_BLANK_URL } from '../../../../../../shared/browser/browser-blank-page'
import { MIO_BROWSER_PAGE_GUEST_WEB_PREFERENCES_ATTRIBUTE } from '../../../../../../shared/browser/guest-lifecycle/browser-guest-web-preferences'
import {
  createTauriNativeBrowserWebview,
  isTauriNativeHost,
  syncTauriNativeBrowserWebviewLayout
} from '@/web/tauri-native-bridge'
import { registerPersistentWebview, webviewRegistry } from '../webview-registry'
import { replacePersistentWebview } from '../browser-webview-disposal'
import { handleGuestWindowCloseMessage } from './browser-page-window-close'

export function setBrowserPageWebviewInputLock(
  webview: BrowserWebviewElement,
  inputLocked: boolean
): void {
  webview.style.pointerEvents = inputLocked ? 'none' : 'auto'
}

export function ensureBrowserPageWebview({
  browserTabId,
  container,
  inputLocked,
  webviewPartition,
  resolveContainer
}: {
  browserTabId: string
  container: HTMLDivElement
  inputLocked: boolean
  webviewPartition: string
  resolveContainer: () => HTMLDivElement | null
}): { container: HTMLDivElement; created: boolean; webview: BrowserWebviewElement } | null {
  let webview = webviewRegistry.get(browserTabId)
  let created = false
  let activeContainer = container
  const parentDrifted = webview?.parentElement !== container

  // Rebuild after parent drift or partition changes: reparenting can recreate the guest and Electron partitions are immutable. Preserve a replacement viewport during parent repair.
  if (webview && (parentDrifted || webview.getAttribute('partition') !== webviewPartition)) {
    if (parentDrifted) {
      void replacePersistentWebview(browserTabId, { preserveViewport: true })
    } else {
      void replacePersistentWebview(browserTabId)
    }
    webview = undefined
    const refreshedContainer = resolveContainer()
    if (!refreshedContainer) {
      return null
    }
    activeContainer = refreshedContainer
  }
  if (webview) {
    setBrowserPageWebviewInputLock(webview, inputLocked)
    return { container: activeContainer, created, webview }
  }

  const tauriHost = isTauriNativeHost()
  if (tauriHost) {
    webview = createTauriNativeBrowserWebview({
      browserPageId: browserTabId,
      partition: webviewPartition,
      visible: false,
      appendToContainer: false
    })
  } else {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: document.createElement('webview') returns a BrowserWebviewElement host proxy.
    webview = document.createElement('webview') as BrowserWebviewElement
    webview.setAttribute('partition', webviewPartition)
    webview.setAttribute('allowpopups', '')
    // Electron spreads webpreferences verbatim; retain camelCase for fullscreen containment and keep the page canvas opaque over Mio’s themed host.
    webview.setAttribute('webpreferences', MIO_BROWSER_PAGE_GUEST_WEB_PREFERENCES_ATTRIBUTE)
  }
  webview.style.display = 'flex'
  webview.style.flex = '1'
  webview.style.width = '100%'
  webview.style.height = '100%'
  webview.style.border = 'none'
  setBrowserPageWebviewInputLock(webview, inputLocked)
  webview.style.background = 'var(--background)'
  const guest = webview
  // A committed synthetic blank document belongs to New Tab, including while its first URL waits.
  guest.addEventListener('load-commit', (event) => {
    if (event.isMainFrame) {
      guest.style.visibility =
        event.url === 'about:blank' || event.url === MIO_BROWSER_BLANK_URL ? 'hidden' : 'visible'
      if (tauriHost) {
        syncTauriNativeBrowserWebviewLayout(browserTabId)
      }
    }
  })
  if (tauriHost) {
    guest.addEventListener('did-start-navigation', (event) => {
      if (event.isMainFrame && !event.isInPlace) {
        guest.style.visibility =
          event.url === 'about:blank' || event.url === MIO_BROWSER_BLANK_URL ? 'hidden' : 'visible'
        syncTauriNativeBrowserWebviewLayout(browserTabId)
      }
    })
  }
  guest.addEventListener('render-process-gone', () => {
    guest.style.visibility = 'hidden'
    if (tauriHost) {
      syncTauriNativeBrowserWebviewLayout(browserTabId)
    }
  })
  guest.addEventListener('ipc-message', (event) => {
    handleGuestWindowCloseMessage(browserTabId, guest, event)
  })
  registerPersistentWebview(browserTabId, webview)
  activeContainer.appendChild(webview)
  created = true

  return { container: activeContainer, created, webview }
}
