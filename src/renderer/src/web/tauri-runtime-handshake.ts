import { invokeNative, isTauriNativeHost } from './tauri-native-host'

const RUNTIME_PAIRING_RETRY_DELAYS_MS = [500, 1500]
let prewarmedPairing: Promise<string> | undefined
let pairingTaken = false

async function requestTauriRuntimePairingWithRetry(): Promise<string> {
  let lastError: unknown
  for (let attempt = 0; attempt <= RUNTIME_PAIRING_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await invokeNative<string>('mio_runtime_pairing')
    } catch (error) {
      lastError = error
      const delayMs = RUNTIME_PAIRING_RETRY_DELAYS_MS[attempt]
      if (delayMs === undefined) {
        break
      }
      await new Promise((resolve) => globalThis.setTimeout(resolve, delayMs))
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

async function beginPairing(): Promise<string> {
  const identityReady = await invokeNative<boolean>(
    'mio_browser_identity_set_renderer_user_agent',
    {
      args: { userAgent: navigator.userAgent }
    }
  )
  if (!identityReady) {
    throw new Error('The Tauri browser identity bridge could not capture the renderer user agent.')
  }
  return requestTauriRuntimePairingWithRetry()
}

export function prewarmTauriRuntimePairing(): void {
  if (!isTauriNativeHost() || prewarmedPairing || pairingTaken) {
    return
  }
  prewarmedPairing = beginPairing()
  // Bootstrap observes the same failure and still owns the retry screen.
  void prewarmedPairing.catch(() => {})
}

export function takeTauriRuntimePairing(): Promise<string> {
  pairingTaken = true
  const pairing = prewarmedPairing ?? beginPairing()
  prewarmedPairing = undefined
  return pairing
}
