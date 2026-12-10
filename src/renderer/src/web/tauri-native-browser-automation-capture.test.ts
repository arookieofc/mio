// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  emitCdpEvent,
  executeTauriBrowserClientAutomation,
  native,
  readCdpMethod,
  resetBrowserAutomation
} from './tauri-native-browser-automation.test-fixture'

function emitConsole(page: string, text: string): void {
  emitCdpEvent({
    browserPageId: page,
    event: 'Runtime.consoleAPICalled',
    params: { type: 'log', args: [{ type: 'string', value: text }], timestamp: 1_700_000_000_000 }
  })
}

beforeEach(resetBrowserAutomation)

describe('Tauri browser capture', () => {
  it('reads nothing outside a capture and enables domains on start', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    emitConsole('page-1', 'before')
    const empty = await executeTauriBrowserClientAutomation('page-1', 1, 'browser.console', {})
    expect(empty).toEqual({ entries: [], truncated: false })
    const started = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.capture.start',
      {}
    )
    expect(started).toEqual({ capturing: true })
    const methods = native.invoke.mock.calls
      .filter(([command]) => command === 'mio_browser_cdp')
      .map(([, args]) => readCdpMethod(args))
    expect(methods).toContain('Runtime.enable')
    expect(methods).toContain('Network.enable')
  })

  it('drops stale history on start and freezes reads on stop', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.capture.start', {})
    emitConsole('page-1', 'first')
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.capture.start', {})
    const cleared = await executeTauriBrowserClientAutomation('page-1', 1, 'browser.console', {})
    expect(cleared).toEqual({ entries: [], truncated: false })
    emitConsole('page-1', 'second')
    const stopped = await executeTauriBrowserClientAutomation(
      'page-1',
      1,
      'browser.capture.stop',
      {}
    )
    expect(stopped).toEqual({ stopped: true })
    emitConsole('page-1', 'after-stop')
    const value = await executeTauriBrowserClientAutomation('page-1', 1, 'browser.console', {})
    expect(value).toEqual({
      entries: [{ level: 'log', text: 'second', timestamp: 1_700_000_000_000 }],
      truncated: false
    })
  })

  it('slices reads to the limit with a truncated flag', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.capture.start', {})
    emitConsole('page-1', 'one')
    emitConsole('page-1', 'two')
    emitConsole('page-1', 'three')
    const value = await executeTauriBrowserClientAutomation('page-1', 1, 'browser.console', {
      limit: 2
    })
    expect(value).toEqual({
      entries: [
        { level: 'log', text: 'two', timestamp: 1_700_000_000_000 },
        { level: 'log', text: 'three', timestamp: 1_700_000_000_000 }
      ],
      truncated: true
    })
  })
})
