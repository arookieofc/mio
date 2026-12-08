import { vi, type Mock } from 'vitest'
import { isRecord } from './tauri-native-browser-automation-cdp'
import {
  executeTauriBrowserClientAutomation as executeAutomation,
  retireTauriBrowserClientAutomation
} from './tauri-native-browser-automation'
import { resetTauriBrowserCdpEventsForTest } from './tauri-native-browser-cdp-events'

export { native }

type InvokeNative = (command: string, args: unknown) => Promise<unknown>

const native: { invoke: Mock<InvokeNative>; listeners: Map<string, (payload: unknown) => void> } =
  vi.hoisted(() => ({
    invoke: vi.fn<InvokeNative>(),
    listeners: new Map<string, (payload: unknown) => void>()
  }))
vi.mock('./tauri-native-host', () => ({
  isTauriNativeHost: () => true,
  invokeNative: native.invoke,
  listenNative: (event: string, handler: (payload: unknown) => void) => {
    native.listeners.set(event, handler)
    return () => {}
  }
}))
vi.mock('./tauri-native-browser-webview', () => ({
  getTauriNativeBrowserPageInfo: () => ({ url: 'https://example.com/', title: 'Example' })
}))

export function executeTauriBrowserClientAutomation(...args: Parameters<typeof executeAutomation>) {
  return executeAutomation(...args)
}

const AX_TREE = {
  nodes: [
    {
      nodeId: '1',
      childIds: [],
      role: { type: 'role', value: 'RootWebArea' },
      name: { type: 'computed', value: '' }
    }
  ]
}

export function readCdpMethod(args: unknown): string {
  if (!isRecord(args) || !isRecord(args.args)) {
    return ''
  }
  const method = args.args.method
  return typeof method === 'string' ? method : ''
}

export function emitCdpEvent(payload: unknown): void {
  native.listeners.get('browser:cdp-event')?.(payload)
}

async function invokeBrowserCdpStub(command: string, args: unknown) {
  if (command !== 'mio_browser_cdp') {
    return undefined
  }
  if (readCdpMethod(args) === 'Accessibility.getFullAXTree') {
    return AX_TREE
  }
  return { result: {} }
}

export function resetBrowserAutomation(): void {
  native.invoke.mockReset()
  native.invoke.mockImplementation(invokeBrowserCdpStub)
  retireTauriBrowserClientAutomation('page-1')
  resetTauriBrowserCdpEventsForTest()
}
