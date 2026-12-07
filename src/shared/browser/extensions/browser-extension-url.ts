import '../../mio-profiles/constants'
import { normalizeBrowserNavigationUrl } from '../navigation/browser-url'

const CHROME_EXTENSION_ID_PATTERN = /^[a-p]{32}$/

export function isChromeExtensionId(value: unknown): value is string {
  return typeof value === 'string' && CHROME_EXTENSION_ID_PATTERN.test(value)
}

/** `chrome-extension://<id>/…` with a well-formed id, else null. */
export function parseChromeExtensionUrl(
  rawUrl: string
): { extensionId: string; url: string } | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'chrome-extension:' || !isChromeExtensionId(parsed.hostname)) {
      return null
    }
    return { extensionId: parsed.hostname, url: parsed.toString() }
  } catch {
    return null
  }
}

/** Webview `src` admission in the renderer; main's attach check decides whether the extension is enabled. */
export function normalizeBrowserGuestSrc(rawUrl: string): string | null {
  return normalizeBrowserNavigationUrl(rawUrl) ?? parseChromeExtensionUrl(rawUrl)?.url ?? null
}
