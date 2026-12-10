import type { RefEntry } from '../../../main/browser/cdp/snapshots/snapshot-engine'
import { invokeNative } from './tauri-native-host'

export type TauriCdpSender = (method: string, params?: Record<string, unknown>) => Promise<unknown>

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function readString(params: Record<string, unknown>, key: string): string | undefined {
  const value = params[key]
  return typeof value === 'string' ? value : undefined
}

export function readNumber(params: Record<string, unknown>, key: string): number | undefined {
  const value = params[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

export function readBoolean(params: Record<string, unknown>, key: string): boolean | undefined {
  const value = params[key]
  return typeof value === 'boolean' ? value : undefined
}

export function requireString(params: Record<string, unknown>, key: string): string {
  const value = readString(params, key)
  if (value === undefined) {
    throw new Error('browser_invalid_params')
  }
  return value
}

export function createTauriCdpSender(browserPageId: string): TauriCdpSender {
  return async (method: string, params: Record<string, unknown> = {}): Promise<unknown> => {
    const envelope = await invokeNative<unknown>('mio_browser_cdp', {
      args: { browserPageId, method, params }
    }).catch(() => {
      throw new Error('browser_cdp_error')
    })
    if (!isRecord(envelope)) {
      throw new Error('browser_cdp_error')
    }
    if (isRecord(envelope.error)) {
      throw new Error('browser_cdp_error')
    }
    // The native pipe returns the raw CDP method result (single-wrapped:
    // Runtime.evaluate arrives as { result: RemoteObject }), so no level is
    // stripped here. Stripping one broke every response.result reader live
    // while double-wrapped mocks kept the tests green.
    return envelope
  }
}

export type AutomationCommandContext = {
  browserPageId: string
  send: TauriCdpSender
  refs: Map<string, RefEntry>
}

export function resolveAutomationRef(refs: Map<string, RefEntry>, element: string): RefEntry {
  const entry = refs.get(element)
  if (!entry) {
    throw new Error('browser_ref_not_found')
  }
  return entry
}

export async function resolveElementObjectId(
  send: TauriCdpSender,
  entry: RefEntry
): Promise<string> {
  const resolved = await send('DOM.resolveNode', {
    backendNodeId: entry.backendDOMNodeId
  }).catch(() => {
    throw new Error('browser_ref_not_found')
  })
  if (!isRecord(resolved) || !isRecord(resolved.object)) {
    throw new Error('browser_ref_not_found')
  }
  const objectId = resolved.object.objectId
  if (typeof objectId !== 'string' || objectId.length === 0) {
    throw new Error('browser_ref_not_found')
  }
  return objectId
}

export async function evaluatePageExpression(
  send: TauriCdpSender,
  expression: string
): Promise<unknown> {
  const response = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true
  }).catch(() => {
    throw new Error('browser_eval_error')
  })
  if (!isRecord(response)) {
    throw new Error('browser_eval_error')
  }
  if (response.exceptionDetails !== undefined) {
    throw new Error('browser_eval_error')
  }
  const result = response.result
  if (!isRecord(result)) {
    return null
  }
  return result.value ?? null
}
