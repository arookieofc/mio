// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import {
  executeTauriBrowserClientAutomation,
  native,
  resetBrowserAutomation
} from './tauri-native-browser-automation.test-fixture'
import { isRecord } from './tauri-native-browser-automation-cdp'
function readCdpCall(args: unknown): { method: string; params: Record<string, unknown> } {
  if (!isRecord(args) || !isRecord(args.args)) {
    return { method: '', params: {} }
  }
  const method = args.args.method
  const params = isRecord(args.args.params) ? args.args.params : {}
  return { method: typeof method === 'string' ? method : '', params }
}

beforeEach(resetBrowserAutomation)

describe('Tauri browser setDevice', () => {
  it('applies metrics, touch and UA for a known preset', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    const value = await executeTauriBrowserClientAutomation('page-1', 1, 'browser.setDevice', {
      name: 'iPhone 15'
    })
    expect(value).toEqual({
      device: 'iPhone 15',
      width: 393,
      height: 659,
      deviceScaleFactor: 3,
      mobile: true
    })
    const calls = native.invoke.mock.calls
      .filter(([command]) => command === 'mio_browser_cdp')
      .map(([, args]) => readCdpCall(args))
    const metrics = calls.find((call) => call.method === 'Emulation.setDeviceMetricsOverride')
    expect(metrics?.params).toMatchObject({ width: 393, height: 659, deviceScaleFactor: 3 })
    const touch = calls.find((call) => call.method === 'Emulation.setTouchEmulationEnabled')
    expect(touch?.params).toEqual({ enabled: true })
    const ua = calls.find((call) => call.method === 'Network.setUserAgentOverride')
    expect(typeof ua?.params.userAgent).toBe('string')
    expect(String(ua?.params.userAgent)).toContain('iPhone')
  })

  it('fails closed for unknown names and missing params', async () => {
    await executeTauriBrowserClientAutomation('page-1', 1, 'browser.snapshot', {})
    await expect(
      executeTauriBrowserClientAutomation('page-1', 1, 'browser.setDevice', {
        name: 'Toaster 3000'
      })
    ).rejects.toThrow('browser_command_unavailable')
    await expect(
      executeTauriBrowserClientAutomation('page-1', 1, 'browser.setDevice', {})
    ).rejects.toThrow('browser_invalid_params')
  })
})
