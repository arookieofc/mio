import type { BrowserGuestMetadata } from '../../../shared/browser/guest-lifecycle/browser-guest-metadata'
import type { BrowserLoadError } from '../../../shared/browser/workspaces/browser-workspace-types'
import type { TauriBrowserPageEvent as BrowserPageEvent } from './tauri-native-browser-events'
import { stableWebContentsId } from './tauri-native-browser-webview-tag'
import { isTauriNativeHost, listenNative } from './tauri-native-host'

export type NativeBrowserMetadataTarget = {
  browserPageId: string
  url: string
  title: string
  loading: boolean
  hasLoadError: boolean
  destroyed: boolean
  history: string[]
  historyIndex: number
}

export type NativeBrowserMetadataPatch = {
  url?: string
  title?: string
  loading?: boolean
  errorPage?: boolean
  loadError?: BrowserLoadError | null
  hasCertificateFailure?: boolean
}

const metadataByPageId = new Map<string, BrowserGuestMetadata>()
const certificateFailurePageIds = new Set<string>()
const listeners = new Set<(state: BrowserGuestMetadata) => void>()
let certificateFailureUnsubscribe: (() => void) | null = null

function ensureCertificateFailureListener(): void {
  if (certificateFailureUnsubscribe || !isTauriNativeHost()) {
    return
  }
  certificateFailureUnsubscribe = listenNative<{
    browserPageId: string
    failure: unknown
  }>('browser:certificate-failure-changed', (event) => {
    const hasFailure = Boolean(event.failure)
    if (hasFailure) {
      certificateFailurePageIds.add(event.browserPageId)
    } else {
      certificateFailurePageIds.delete(event.browserPageId)
    }
    const existing = metadataByPageId.get(event.browserPageId)
    if (!existing || existing.hasCertificateFailure === hasFailure) {
      return
    }
    const next: BrowserGuestMetadata = {
      ...existing,
      revision: existing.revision + 1,
      kind: 'snapshot',
      hasCertificateFailure: hasFailure
    }
    metadataByPageId.set(event.browserPageId, next)
    emitGuestMetadata(next)
  })
}

function emitGuestMetadata(state: BrowserGuestMetadata): void {
  for (const listener of Array.from(listeners)) {
    if (listeners.has(listener)) {
      listener(state)
    }
  }
}

export function recordNativeBrowserPageHistory(
  page: Pick<NativeBrowserMetadataTarget, 'history' | 'historyIndex'>,
  url: string
): void {
  if (page.history[page.historyIndex] === url) {
    return
  }
  if (page.historyIndex > 0 && page.history[page.historyIndex - 1] === url) {
    page.historyIndex -= 1
    return
  }
  if (page.historyIndex < page.history.length - 1 && page.history[page.historyIndex + 1] === url) {
    page.historyIndex += 1
    return
  }
  page.history = [...page.history.slice(0, page.historyIndex + 1), url]
  page.historyIndex = page.history.length - 1
}

export function initTauriNativeBrowserGuestMetadata(page: NativeBrowserMetadataTarget): void {
  ensureCertificateFailureListener()
  const initial: BrowserGuestMetadata = {
    browserPageId: page.browserPageId,
    webContentsId: stableWebContentsId(page.browserPageId),
    revision: 1,
    navigationRevision: 1,
    kind: 'snapshot',
    url: page.url,
    title: page.title,
    loading: page.loading,
    canGoBack: page.historyIndex > 0,
    canGoForward: page.historyIndex < page.history.length - 1,
    errorPage: false,
    loadError: null,
    hasCertificateFailure: certificateFailurePageIds.has(page.browserPageId)
  }
  metadataByPageId.set(page.browserPageId, initial)
  emitGuestMetadata(initial)
}

export function updateTauriNativeBrowserGuestMetadata(
  page: NativeBrowserMetadataTarget,
  kind: Exclude<BrowserGuestMetadata['kind'], 'retired'>,
  patch: NativeBrowserMetadataPatch = {}
): void {
  ensureCertificateFailureListener()
  const existing = metadataByPageId.get(page.browserPageId)
  const advancesNavigation = kind === 'start' || kind === 'navigation' || kind === 'in-page'
  const nextUrl = patch.url ?? page.url
  const nextLoadError =
    patch.loadError !== undefined ? patch.loadError : (existing?.loadError ?? null)
  const nextErrorPage =
    patch.errorPage ?? (Boolean(nextLoadError) || nextUrl.startsWith('chrome-error://'))
  const next: BrowserGuestMetadata = {
    browserPageId: page.browserPageId,
    webContentsId: stableWebContentsId(page.browserPageId),
    revision: (existing?.revision ?? 0) + 1,
    navigationRevision: (existing?.navigationRevision ?? 0) + (advancesNavigation ? 1 : 0),
    kind,
    url: nextUrl,
    title: patch.title ?? page.title,
    loading: patch.loading ?? page.loading,
    canGoBack: page.historyIndex > 0,
    canGoForward: page.historyIndex < page.history.length - 1,
    errorPage: nextErrorPage,
    loadError: nextLoadError,
    hasCertificateFailure:
      patch.hasCertificateFailure ??
      existing?.hasCertificateFailure ??
      certificateFailurePageIds.has(page.browserPageId)
  }
  metadataByPageId.set(page.browserPageId, next)
  emitGuestMetadata(next)
}

export function applyPageEventToGuestMetadata(
  page: NativeBrowserMetadataTarget,
  event: BrowserPageEvent
): void {
  if (event.eventType === 'did-start-navigation') {
    if (event.isMainFrame !== false && !event.isInPlace) {
      page.hasLoadError = false
      updateTauriNativeBrowserGuestMetadata(page, 'start', { loadError: null, errorPage: false })
    }
  } else if (event.eventType === 'did-start-loading') {
    page.loading = true
    updateTauriNativeBrowserGuestMetadata(page, 'start')
  } else if (event.eventType === 'did-fail-load') {
    if (event.isMainFrame !== false && event.errorCode !== -3) {
      page.loading = false
      page.hasLoadError = true
      updateTauriNativeBrowserGuestMetadata(page, 'failure', {
        errorPage: true,
        loadError: {
          code: event.errorCode ?? -1,
          description: event.errorDescription || 'Browser page failed to load.',
          validatedUrl: event.validatedUrl ?? event.url ?? page.url
        }
      })
    }
  } else if (event.eventType === 'did-stop-loading') {
    page.loading = false
    updateTauriNativeBrowserGuestMetadata(page, 'stop')
  } else if (event.eventType === 'did-navigate') {
    page.loading = false
    if (page.url.startsWith('chrome-error://')) {
      updateTauriNativeBrowserGuestMetadata(page, 'navigation', { errorPage: true })
    } else {
      page.hasLoadError = false
      updateTauriNativeBrowserGuestMetadata(page, 'navigation', {
        loadError: null,
        errorPage: false
      })
    }
  } else if (event.eventType === 'did-navigate-in-page') {
    updateTauriNativeBrowserGuestMetadata(page, 'in-page')
  } else if (event.eventType === 'page-title-updated') {
    updateTauriNativeBrowserGuestMetadata(page, 'title')
  } else if (event.eventType === 'destroyed') {
    page.loading = false
    page.destroyed = true
    retireTauriNativeBrowserGuestMetadata(page)
  }
}

export function retireTauriNativeBrowserGuestMetadata(
  page: Pick<NativeBrowserMetadataTarget, 'browserPageId'>
): void {
  const existing = metadataByPageId.get(page.browserPageId)
  certificateFailurePageIds.delete(page.browserPageId)
  if (!existing) {
    return
  }
  metadataByPageId.delete(page.browserPageId)
  emitGuestMetadata({
    ...existing,
    revision: existing.revision + 1,
    kind: 'retired',
    loading: false
  })
}

export function getTauriNativeBrowserGuestMetadata(
  browserPageId: string,
  webContentsId: number
): BrowserGuestMetadata | null {
  const entry = metadataByPageId.get(browserPageId)
  if (!entry || entry.webContentsId !== webContentsId) {
    return null
  }
  return entry
}

export function subscribeTauriNativeBrowserGuestMetadata(
  callback: (state: BrowserGuestMetadata) => void
): () => void {
  ensureCertificateFailureListener()
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}
