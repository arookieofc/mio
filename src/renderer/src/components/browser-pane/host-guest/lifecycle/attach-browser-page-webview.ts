import type { Dispatch, DragEvent, MutableRefObject, SetStateAction } from 'react'
import {
  normalizeBrowserNavigationUrl,
  redactKagiSessionToken
} from '../../../../../../shared/browser/navigation/browser-url'
import { ensureBrowserPageWebview } from './browser-page-webview'
import { webviewRegistry } from '../webview-registry'
import { isBrowserPageMountAdmitted } from '../retention/browser-page-mount-admission'
import {
  applyBrowserPageViewportLayout,
  ensureBrowserPageViewport
} from '../viewport/browser-page-viewport'
import { seedLiveBrowserUrl } from '../../describe-page/live-browser-url-registry'
import { bindBrowserPageWebviewListeners } from './bind-browser-page-webview-listeners'
import type { BrowserPageWebviewGuestSessionArgs } from './browser-page-webview-guest-session'
import type { BrowserPageWebviewNavigationHandlersArgs } from './browser-page-webview-navigation-handlers'

export type AttachBrowserPageWebviewArgs = Omit<
  BrowserPageWebviewGuestSessionArgs &
    Omit<BrowserPageWebviewNavigationHandlersArgs, keyof BrowserPageWebviewGuestSessionArgs>,
  'webview'
> & {
  webviewPartition: string
  isActive: boolean
  isPaintable: boolean
  inputLockedRef: MutableRefObject<boolean>
  handleInternalFileDragOverRef: MutableRefObject<(event: DragEvent<HTMLDivElement>) => void>
  handleInternalFileDropRef: MutableRefObject<(event: DragEvent<HTMLDivElement>) => void>
  dismissAddressBarSuggestionsRef: MutableRefObject<(() => void) | null>
  initialBrowserUrlRef: MutableRefObject<string>
  validateVisibleGuestRegistrationRef: MutableRefObject<() => void>
  retryGuestRecoveryRef: MutableRefObject<() => void>
  setFindOpen: Dispatch<SetStateAction<boolean>>
}

export function attachBrowserPageWebview(
  args: AttachBrowserPageWebviewArgs
): (() => void) | undefined {
  if (
    !webviewRegistry.has(args.browserTabId) &&
    !args.isPaintableRef.current &&
    !isBrowserPageMountAdmitted(args.browserTabId)
  ) {
    return
  }
  const {
    browserTabId,
    workspaceId,
    webviewPartition,
    isActive,
    isPaintable,
    inputLockedRef,
    webviewRef,
    handleInternalFileDragOverRef,
    handleInternalFileDropRef,
    dismissAddressBarSuggestionsRef,
    browserTabUrlRef,
    lastKnownWebviewUrlRef
  } = args

  const viewport = ensureBrowserPageViewport(browserTabId, workspaceId)
  let container = viewport?.container ?? null
  let webviewContainer = viewport?.content ?? null
  if (!container || !webviewContainer) {
    return
  }

  const ensuredWebview = ensureBrowserPageWebview({
    browserTabId,
    container: webviewContainer,
    inputLocked: inputLockedRef.current,
    webviewPartition,
    resolveContainer: () => ensureBrowserPageViewport(browserTabId, workspaceId)?.content ?? null
  })
  if (!ensuredWebview) {
    return
  }
  container = ensureBrowserPageViewport(browserTabId, workspaceId)?.container ?? null
  webviewContainer = ensuredWebview.container
  if (!container || !webviewContainer) {
    return
  }
  args.invalidateBrowserAnnotationDocumentRef.current()
  const webview = ensuredWebview.webview
  const needsInitialNavigation = ensuredWebview.created
  seedLiveBrowserUrl(browserTabId, redactKagiSessionToken(browserTabUrlRef.current))

  if (!ensuredWebview.created) {
    // pointerEvents already applied inside ensureBrowserPageWebview for the reused-webview path.
    // Why: seed from the store URL (getURL() can throw during attach) so URL sync won't force-navigate an already-correct webview.
    lastKnownWebviewUrlRef.current = normalizeBrowserNavigationUrl(browserTabUrlRef.current) ?? null
  }

  webviewRef.current = webview

  // Why: un-park the shell before webview.src is assigned or the guest navigates while hidden and stays blank (the visibility layout effect doesn't re-run on first appear).
  applyBrowserPageViewportLayout(browserTabId, { paintable: isPaintable, active: isActive })

  const onContainerDragOver = (event: globalThis.DragEvent): void => {
    handleInternalFileDragOverRef.current(event as unknown as DragEvent<HTMLDivElement>)
  }
  const onContainerDrop = (event: globalThis.DragEvent): void => {
    handleInternalFileDropRef.current(event as unknown as DragEvent<HTMLDivElement>)
  }
  container.addEventListener('dragover', onContainerDragOver)
  container.addEventListener('drop', onContainerDrop)

  const dismissAddressBarSuggestions = (): void => {
    dismissAddressBarSuggestionsRef.current?.()
  }

  return bindBrowserPageWebviewListeners({
    container,
    webview,
    needsInitialNavigation,
    onContainerDragOver,
    onContainerDrop,
    dismissAddressBarSuggestions,
    args
  })
}
