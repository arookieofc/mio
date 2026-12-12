// @vitest-environment happy-dom
import type { BrowserWebviewElement } from '../../../shared/desktop-api/browser-webview-element'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTauriNativeBrowserWebview,
  hasTauriNativeBrowserPage,
  removeTauriNativeBrowserPage,
  syncTauriNativeBrowserWebviewLayout
} from './tauri-native-browser-webview'

const native = vi.hoisted(() => ({
  invoke: vi.fn(),
  pageEventHandlers: [] as ((event: unknown) => void)[]
}))
vi.mock('./tauri-native-host', () => ({
  isTauriNativeHost: () => true,
  invokeNative: native.invoke,
  listenNative: (channel: string, handler: (event: unknown) => void) => {
    if (channel === 'browser:page-event') {
      native.pageEventHandlers.push(handler)
    }
    return () => {}
  }
}))

const browserPageId = 'tauri-browser-lifecycle-test'

function createPage() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const webview = createTauriNativeBrowserWebview({
    browserPageId,
    container,
    partition: 'persist:mio-browser',
    visible: false
  })
  return { container, webview }
}

function closeCalls() {
  return native.invoke.mock.calls.filter(([command]) => command === 'mio_browser_close')
}

describe('Tauri browser webview removal', () => {
  beforeEach(() => {
    native.invoke
      .mockReset()
      .mockImplementation(async (command: string) =>
        command === 'mio_browser_create' ? { url: 'about:blank' } : undefined
      )
  })

  afterEach(() => {
    removeTauriNativeBrowserPage(browserPageId)
    document.body.replaceChildren()
  })

  it('detaches the proxy and closes its native page exactly once', async () => {
    const { container, webview } = createPage()
    await vi.waitFor(() =>
      expect(native.invoke).toHaveBeenCalledWith('mio_browser_set_bounds', expect.anything())
    )

    expect(() => webview.remove()).not.toThrow()
    webview.remove()

    expect(container.children).toHaveLength(0)
    expect(hasTauriNativeBrowserPage(browserPageId)).toBe(false)
    await vi.waitFor(() => expect(closeCalls()).toHaveLength(1))
    expect(closeCalls()[0]).toEqual(['mio_browser_close', { args: { browserPageId } }])
  })

  it('supports removal through the browser page registry', async () => {
    const { container } = createPage()

    expect(() => removeTauriNativeBrowserPage(browserPageId)).not.toThrow()
    removeTauriNativeBrowserPage(browserPageId)

    expect(container.children).toHaveLength(0)
    expect(hasTauriNativeBrowserPage(browserPageId)).toBe(false)
    await vi.waitFor(() => expect(closeCalls()).toHaveLength(1))
  })

  it('waits for pending native creation before closing a removed page', async () => {
    const pending = Promise.withResolvers<{ url: string }>()
    native.invoke.mockImplementation((command: string) =>
      command === 'mio_browser_create' ? pending.promise : Promise.resolve()
    )
    const { container, webview } = createPage()

    expect(() => webview.remove()).not.toThrow()
    expect(container.children).toHaveLength(0)
    expect(closeCalls()).toHaveLength(0)

    pending.resolve({ url: 'about:blank' })
    await vi.waitFor(() => expect(closeCalls()).toHaveLength(1))
    expect(hasTauriNativeBrowserPage(browserPageId)).toBe(false)
  })
  describe('Tauri browser webview find', () => {
    beforeEach(() => {
      native.invoke.mockReset().mockImplementation(async (command: string, args: unknown) => {
        if (command === 'mio_browser_create') {
          return { url: 'about:blank' }
        }
        if (command === 'mio_browser_cdp') {
          const params = (args as { args?: { method?: string } }).args
          if (params?.method === 'Runtime.evaluate') {
            return { result: { value: { found: true, matches: 3, ordinal: 1 } } }
          }
          return { result: {} }
        }
        return undefined
      })
    })
    afterEach(() => {
      removeTauriNativeBrowserPage(browserPageId)
      document.body.replaceChildren()
    })
    it('reports match counts through found-in-page', async () => {
      const { webview } = createPage()
      const seen: unknown[] = []
      webview.addEventListener('found-in-page', (event: Event) => {
        seen.push((event as unknown as { result: unknown }).result)
      })
      webview.findInPage('foo')
      await vi.waitFor(() =>
        expect(seen).toEqual([
          { requestId: expect.any(Number), activeMatchOrdinal: 1, matches: 3, finalUpdate: true }
        ])
      )
    })
    it('clears the selection on stopFindInPage', async () => {
      const { webview } = createPage()
      webview.stopFindInPage('clearSelection')
      await vi.waitFor(() =>
        expect(
          native.invoke.mock.calls.some(
            ([command, args]) =>
              command === 'mio_browser_cdp' && JSON.stringify(args).includes('removeAllRanges')
          )
        ).toBe(true)
      )
    })
    it('reloads ignoring the cache with a plain-reload fallback', async () => {
      const { webview } = createPage()
      webview.reloadIgnoringCache()
      await vi.waitFor(() =>
        expect(native.invoke).toHaveBeenCalledWith(
          'mio_browser_cdp',
          expect.objectContaining({
            args: expect.objectContaining({ method: 'Page.reload' })
          })
        )
      )
    })
  })
  describe('Tauri browser webview lifecycle parity events', () => {
    beforeEach(() => {
      native.invoke.mockReset().mockImplementation(async (command: string) => {
        if (command === 'mio_browser_create') {
          return { url: 'https://example.com/' }
        }
        return undefined
      })
    })
    afterEach(() => {
      removeTauriNativeBrowserPage(browserPageId)
      document.body.replaceChildren()
    })

    function emitPageEvent(payload: Record<string, unknown>) {
      expect(native.pageEventHandlers).toHaveLength(1)
      for (const handler of native.pageEventHandlers) {
        handler({ browserPageId, ...payload })
      }
    }

    function collectEvents(webview: BrowserWebviewElement, name: string) {
      const seen: unknown[] = []
      webview.addEventListener(name, (event: Event) => {
        seen.push(event)
      })
      return seen
    }

    it('forwards redirect navigations with commit metadata', () => {
      const { webview } = createPage()
      const seen = collectEvents(webview, 'did-redirect-navigation')
      emitPageEvent({
        eventType: 'did-redirect-navigation',
        url: 'https://example.com/login',
        isMainFrame: true,
        isInPlace: false
      })
      expect(seen).toHaveLength(1)
      const detail = seen[0] as Record<string, unknown>
      expect(detail.url).toBe('https://example.com/login')
      expect(detail.isMainFrame).toBe(true)
      expect(detail.isInPlace).toBe(false)
      expect(webview.getURL()).toBe('https://example.com/login')
    })

    it('forwards same-document commits as in-place navigations', () => {
      const { webview } = createPage()
      const seen = collectEvents(webview, 'did-navigate-in-page')
      emitPageEvent({
        eventType: 'did-navigate-in-page',
        url: 'https://example.com/#section',
        isMainFrame: true,
        isInPlace: true
      })
      expect(seen).toHaveLength(1)
      const detail = seen[0] as Record<string, unknown>
      expect(detail.url).toBe('https://example.com/#section')
      expect(detail.isInPlace).toBe(true)
      expect(webview.getURL()).toBe('https://example.com/#section')
    })

    it('forwards favicon updates without touching the committed url', async () => {
      const { webview } = createPage()
      await vi.waitFor(() => expect(webview.getURL()).toBe('https://example.com/'))
      const seen = collectEvents(webview, 'page-favicon-updated')
      emitPageEvent({
        eventType: 'page-favicon-updated',
        favicons: ['https://example.com/favicon.ico']
      })
      expect(seen).toHaveLength(1)
      const detail = seen[0] as Record<string, unknown>
      expect(detail.favicons).toEqual(['https://example.com/favicon.ico'])
      expect(webview.getURL()).toBe('https://example.com/')
    })

    it('forwards renderer crashes with the Electron reason', async () => {
      const { webview } = createPage()
      await vi.waitFor(() => expect(webview.getURL()).toBe('https://example.com/'))
      const seen = collectEvents(webview, 'render-process-gone')
      emitPageEvent({ eventType: 'render-process-gone', reason: 'crashed', exitCode: 3 })
      expect(seen).toHaveLength(1)
      const detail = seen[0] as Record<string, unknown>
      expect(detail.reason).toBe('crashed')
      expect(detail.exitCode).toBe(3)
      expect(webview.getURL()).toBe('https://example.com/')
    })
  })
})

describe('Tauri browser webview layout and navigation queuing', () => {
  beforeEach(() => {
    native.invoke
      .mockReset()
      .mockImplementation(async (command: string) =>
        command === 'mio_browser_create' ? { url: 'about:blank' } : undefined
      )
  })

  afterEach(() => {
    removeTauriNativeBrowserPage(browserPageId)
    document.body.replaceChildren()
  })

  function emitPageEvent(payload: Record<string, unknown>) {
    expect(native.pageEventHandlers.length).toBeGreaterThan(0)
    for (const handler of native.pageEventHandlers) {
      handler({ browserPageId, ...payload })
    }
  }

  it('preserves a queued navigation url when mio_browser_create resolves later', async () => {
    const pending = Promise.withResolvers<{ url: string }>()
    native.invoke.mockImplementation((command: string) =>
      command === 'mio_browser_create' ? pending.promise : Promise.resolve()
    )
    const { webview } = createPage()
    webview.src = 'https://target.test/pr/297'

    pending.resolve({ url: 'about:blank' })
    await vi.waitFor(() =>
      expect(native.invoke).toHaveBeenCalledWith('mio_browser_navigate', {
        args: { browserPageId, url: 'https://target.test/pr/297' }
      })
    )
    expect(webview.getURL()).toBe('https://target.test/pr/297')
  })

  it('dispatches did-finish-load on clean stop but suppresses it after main-frame load failure', async () => {
    const { webview } = createPage()
    await vi.waitFor(() => expect(native.pageEventHandlers.length).toBeGreaterThan(0))
    let finishCount = 0
    webview.addEventListener('did-finish-load', () => {
      finishCount += 1
    })

    emitPageEvent({
      eventType: 'did-start-navigation',
      url: 'https://example.com/',
      isMainFrame: true
    })
    emitPageEvent({ eventType: 'did-stop-loading', url: 'https://example.com/' })
    expect(finishCount).toBe(1)

    emitPageEvent({
      eventType: 'did-start-navigation',
      url: 'https://down.test/',
      isMainFrame: true
    })
    emitPageEvent({
      eventType: 'did-fail-load',
      errorCode: -105,
      errorDescription: 'ERR_NAME_NOT_RESOLVED',
      validatedUrl: 'https://down.test/',
      isMainFrame: true
    })
    emitPageEvent({ eventType: 'did-stop-loading', url: 'https://down.test/' })
    expect(finishCount).toBe(1)
  })

  function mockRect(left: number, top: number, width: number, height: number): DOMRect {
    return {
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      x: left,
      y: top,
      toJSON: () => ({})
    }
  }

  it('orders bounds before show, deduplicates identical syncs, and hides under occluding overlays', async () => {
    const { webview } = createPage()
    await vi.waitFor(() =>
      expect(native.invoke).toHaveBeenCalledWith('mio_browser_set_bounds', expect.anything())
    )
    webview.getBoundingClientRect = () => mockRect(20, 40, 800, 600)
    webview.style.visibility = 'visible'
    native.invoke.mockClear()

    syncTauriNativeBrowserWebviewLayout(browserPageId)
    await vi.waitFor(() =>
      expect(native.invoke.mock.calls.map(([command]) => command)).toEqual([
        'mio_browser_set_bounds',
        'mio_browser_set_visible'
      ])
    )
    expect(native.invoke.mock.calls[0]?.[1]).toEqual({
      args: { browserPageId, bounds: { x: 20, y: 40, width: 800, height: 600 } }
    })
    expect(native.invoke.mock.calls[1]?.[1]).toEqual({
      args: { browserPageId, visible: true }
    })

    native.invoke.mockClear()
    syncTauriNativeBrowserWebviewLayout(browserPageId)
    await Promise.resolve()
    await Promise.resolve()
    expect(native.invoke).not.toHaveBeenCalled()

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    dialog.getBoundingClientRect = () => mockRect(100, 100, 200, 200)
    document.body.appendChild(dialog)

    syncTauriNativeBrowserWebviewLayout(browserPageId)
    await vi.waitFor(() =>
      expect(native.invoke).toHaveBeenCalledWith('mio_browser_set_visible', {
        args: { browserPageId, visible: false }
      })
    )
  })
})
