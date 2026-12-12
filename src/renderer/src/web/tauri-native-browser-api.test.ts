// @vitest-environment happy-dom
import type { BrowserGuestMetadata } from '../../../shared/browser/guest-lifecycle/browser-guest-metadata'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTauriNativeBrowserApi } from './tauri-native-browser-api'
import {
  createTauriNativeBrowserWebview,
  removeTauriNativeBrowserPage
} from './tauri-native-browser-webview'

const native = vi.hoisted(() => ({
  invoke: vi.fn(),
  pageEventHandlers: [] as ((event: unknown) => void)[]
}))
vi.mock('./tauri-native-host', () => ({
  isTauriNativeHost: () => true,
  invokeNative: native.invoke,
  listenNative: (channel: string, handler: (event: unknown) => void) => {
    if (channel !== 'browser:page-event') {
      return () => {}
    }
    native.pageEventHandlers.push(handler)
    return () => {
      const index = native.pageEventHandlers.indexOf(handler)
      if (index !== -1) {
        native.pageEventHandlers.splice(index, 1)
      }
    }
  }
}))

type NavigationUpdate = { browserPageId: string; url: string; title: string }

const navigationCleanups: (() => void)[] = []

function collectNavigationUpdates() {
  const api = createTauriNativeBrowserApi()
  const seen: NavigationUpdate[] = []
  const unsubscribe = api.onNavigationUpdate?.((event) => {
    seen.push(event)
  })
  if (unsubscribe) {
    navigationCleanups.push(unsubscribe)
  }
  return seen
}

function emitPageEvent(payload: Record<string, unknown>) {
  expect(native.pageEventHandlers.length).toBeGreaterThan(0)
  for (const handler of native.pageEventHandlers) {
    handler({ browserPageId: 'page-1', ...payload })
  }
}

describe('Tauri browser navigation updates', () => {
  afterEach(() => {
    while (navigationCleanups.length > 0) {
      navigationCleanups.pop()?.()
    }
  })

  it('forwards committed navigations and title updates', () => {
    const seen = collectNavigationUpdates()
    emitPageEvent({ eventType: 'did-navigate', url: 'https://example.com/', title: null })
    emitPageEvent({
      eventType: 'page-title-updated',
      url: 'https://example.com/',
      title: 'Example'
    })
    expect(seen).toEqual([
      { browserPageId: 'page-1', url: 'https://example.com/', title: '' },
      { browserPageId: 'page-1', url: 'https://example.com/', title: 'Example' }
    ])
  })

  it('forwards same-document commits so SPA clicks update the tab url', () => {
    const seen = collectNavigationUpdates()
    emitPageEvent({
      eventType: 'did-navigate-in-page',
      url: 'https://example.com/#section',
      isInPlace: true
    })
    expect(seen).toEqual([
      { browserPageId: 'page-1', url: 'https://example.com/#section', title: '' }
    ])
  })

  it('keeps the known page title when the commit carries none', () => {
    native.invoke.mockImplementation(async (command: string) =>
      command === 'mio_browser_create' ? { url: 'https://example.com/' } : undefined
    )
    const container = document.createElement('div')
    document.body.appendChild(container)
    createTauriNativeBrowserWebview({
      browserPageId: 'page-1',
      container,
      partition: 'persist:mio-browser',
      visible: false
    })
    const seen = collectNavigationUpdates()
    emitPageEvent({
      eventType: 'page-title-updated',
      url: 'https://example.com/',
      title: 'Example'
    })
    emitPageEvent({ eventType: 'did-navigate', url: 'https://example.com/next', title: null })
    expect(seen).toEqual([
      { browserPageId: 'page-1', url: 'https://example.com/', title: 'Example' },
      { browserPageId: 'page-1', url: 'https://example.com/next', title: 'Example' }
    ])
    removeTauriNativeBrowserPage('page-1')
    document.body.replaceChildren()
  })

  it('ignores interim events like load starts and redirects', () => {
    const seen = collectNavigationUpdates()
    emitPageEvent({ eventType: 'did-start-loading', url: 'https://example.com/' })
    emitPageEvent({ eventType: 'did-redirect-navigation', url: 'https://example.com/login' })
    emitPageEvent({ eventType: 'did-stop-loading', url: 'https://example.com/' })
    expect(seen).toEqual([])
  })
})

describe('Tauri browser guest metadata and failure filtering', () => {
  beforeEach(() => {
    native.invoke
      .mockReset()
      .mockImplementation(async (command: string) =>
        command === 'mio_browser_create' ? { url: 'about:blank' } : undefined
      )
  })

  afterEach(() => {
    removeTauriNativeBrowserPage('page-1')
    document.body.replaceChildren()
  })

  it('tracks monotonic revisions across navigations and retires on unregisterGuest', async () => {
    const api = createTauriNativeBrowserApi()
    await expect(
      api.preparePageAttach?.({
        browserPageId: 'page-1',
        partition: 'persist:mio-browser',
        url: 'https://github.com/arookieofc/mio/pull/297'
      })
    ).resolves.toBe('https://github.com/arookieofc/mio/pull/297')

    const seen: BrowserGuestMetadata[] = []
    const unsubscribe = api.onGuestMetadata?.((state) => {
      seen.push(state)
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const webview = createTauriNativeBrowserWebview({
      browserPageId: 'page-1',
      container,
      partition: 'persist:mio-browser',
      visible: false
    })
    const webContentsId = webview.getWebContentsId()

    await expect(
      api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId: webContentsId + 1 })
    ).resolves.toBeNull()
    const initial = await api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId })
    expect(seen[0]?.revision).toBe(1)
    expect(seen[0]?.navigationRevision).toBe(1)
    expect(initial?.revision).toBeGreaterThanOrEqual(1)
    expect(initial?.navigationRevision).toBe(1)

    emitPageEvent({
      eventType: 'did-start-loading',
      url: 'https://github.com/arookieofc/mio/pull/297'
    })
    emitPageEvent({
      eventType: 'did-navigate',
      url: 'https://github.com/arookieofc/mio/pull/297',
      title: null
    })
    emitPageEvent({
      eventType: 'page-title-updated',
      url: 'https://github.com/arookieofc/mio/pull/297',
      title: 'PR 297'
    })

    for (let i = 1; i < seen.length; i += 1) {
      expect(seen[i].revision).toBeGreaterThan(seen[i - 1].revision)
    }

    const titleSnapshot = seen.at(-1)
    expect(titleSnapshot?.kind).toBe('title')
    expect(titleSnapshot?.navigationRevision).toBe(seen.at(-2)?.navigationRevision)

    const current = await api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId })
    expect(current).toMatchObject({
      url: 'https://github.com/arookieofc/mio/pull/297',
      title: 'PR 297',
      loading: false,
      errorPage: false,
      loadError: null
    })

    await api.unregisterGuest?.({ browserPageId: 'page-1' })
    expect(seen.at(-1)?.kind).toBe('retired')
    expect(seen.at(-1)?.revision).toBeGreaterThan(titleSnapshot!.revision)
    await expect(
      api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId })
    ).resolves.toBeNull()
    unsubscribe?.()
  })

  it('ignores aborted (-3) and subframe errors while recording main-frame load failures', async () => {
    const api = createTauriNativeBrowserApi()
    const failures: unknown[] = []
    const unsubscribe = api.onGuestLoadFailed?.((event) => {
      failures.push(event)
    })

    const container = document.createElement('div')
    document.body.appendChild(container)
    const webview = createTauriNativeBrowserWebview({
      browserPageId: 'page-1',
      container,
      partition: 'persist:mio-browser',
      visible: false
    })
    const webContentsId = webview.getWebContentsId()

    emitPageEvent({
      eventType: 'did-fail-load',
      errorCode: -3,
      errorDescription: 'ERR_ABORTED',
      validatedUrl: 'https://example.com/a',
      isMainFrame: true
    })
    emitPageEvent({
      eventType: 'did-fail-load',
      errorCode: -105,
      errorDescription: 'ERR_NAME_NOT_RESOLVED',
      validatedUrl: 'https://subframe.test/',
      isMainFrame: false
    })
    expect(failures).toEqual([])
    const beforeFailure = await api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId })
    expect(beforeFailure?.loadError).toBeNull()
    expect(beforeFailure?.errorPage).toBe(false)

    emitPageEvent({
      eventType: 'did-fail-load',
      errorCode: -105,
      errorDescription: 'ERR_NAME_NOT_RESOLVED',
      validatedUrl: 'https://example.com/down',
      isMainFrame: true
    })
    expect(failures).toEqual([
      {
        browserPageId: 'page-1',
        loadError: {
          code: -105,
          description: 'ERR_NAME_NOT_RESOLVED',
          validatedUrl: 'https://example.com/down'
        }
      }
    ])
    const afterFailure = await api.getGuestMetadata?.({ browserPageId: 'page-1', webContentsId })
    expect(afterFailure?.errorPage).toBe(true)
    expect(afterFailure?.loadError).toEqual({
      code: -105,
      description: 'ERR_NAME_NOT_RESOLVED',
      validatedUrl: 'https://example.com/down'
    })
    unsubscribe?.()
  })
})
