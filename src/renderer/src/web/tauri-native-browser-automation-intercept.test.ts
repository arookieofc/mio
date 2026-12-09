// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  emitCdpEvent,
  executeTauriBrowserClientAutomation,
  native,
  readCdpMethod,
  resetBrowserAutomation
} from './tauri-native-browser-automation.test-fixture'
import { resetTauriBrowserInterceptForTest } from './tauri-native-browser-automation-intercept'

beforeEach(() => {
  resetBrowserAutomation()
  resetTauriBrowserInterceptForTest()
})

describe('Tauri browser intercept', () => {
  it('records sent requests without holding them', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    const enabled = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.intercept.enable',
      { patterns: ['*://example.com/*'] }
    )
    expect(enabled).toEqual({ enabled: true, patterns: ['*://example.com/*'] })
    emitCdpEvent({
      browserPageId: 'page-1',
      event: 'Network.requestWillBeSent',
      params: {
        requestId: 'sent-1',
        request: {
          url: 'https://example.com/app.js',
          method: 'GET',
          headers: { accept: '*/*' }
        },
        type: 'Script'
      }
    })
    emitCdpEvent({
      browserPageId: 'page-1',
      event: 'Network.requestWillBeSent',
      params: {
        requestId: 'sent-2',
        request: {
          url: 'https://other.test/style.css',
          method: 'GET',
          headers: {}
        },
        type: 'Stylesheet'
      }
    })
    const listed = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.intercept.list',
      {}
    )
    expect(listed).toEqual({
      requests: [
        {
          id: 'sent-1',
          url: 'https://example.com/app.js',
          method: 'GET',
          headers: { accept: '*/*' },
          resourceType: 'Script'
        }
      ]
    })
    const enabledNetwork = native.invoke.mock.calls.some(
      ([command, args]) => command === 'mio_browser_cdp' && readCdpMethod(args) === 'Network.enable'
    )
    expect(enabledNetwork).toBe(true)
    const held = native.invoke.mock.calls.some(
      ([command, args]) => command === 'mio_browser_cdp' && readCdpMethod(args) === 'Fetch.enable'
    )
    expect(held).toBe(false)
  })

  it('defaults patterns and clears on disable', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    const enabled = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.intercept.enable',
      {}
    )
    expect(enabled).toEqual({ enabled: true, patterns: ['*'] })
    const disabled = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.intercept.disable',
      {}
    )
    expect(disabled).toEqual({ disabled: true })
    const listed = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.intercept.list',
      {}
    )
    expect(listed).toEqual({ requests: [] })
  })
})
