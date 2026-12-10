import type { BrowserExtensionFailure } from './browser-extension-types'

/** Exact origin only: a prefix match would hand install rights to look-alike hosts. */
export const CHROME_WEB_STORE_ORIGIN = 'https://chromewebstore.google.com'
export const CHROME_WEB_STORE_HOME_URL = `${CHROME_WEB_STORE_ORIGIN}/`

/** Mio's own install/uninstall confirmation, shown by the trusted renderer. */
export type BrowserExtensionInstallPromptRequest = {
  requestId: string
  /** `permissions`: an installed extension's permissions.request for optional access. */
  kind: 'install' | 'uninstall' | 'permissions'
  name: string
  iconDataUrl: string | null
  /** API permissions as the manifest names them; the renderer turns them into plain language. */
  permissions: string[]
  /** Host patterns from host_permissions, MV2 permissions and content script matches. */
  hostPermissions: string[]
  /** Browser profile the extension is turned on in, for install prompts. */
  profileLabel: string | null
}

export type BrowserExtensionInstallPromptResponse = { requestId: string; accepted: boolean }

export type BrowserExtensionWebStoreInstallResult =
  | { status: 'installed'; name: string }
  | { status: 'cancelled' }
  | { status: 'failed'; error: string; failure?: BrowserExtensionFailure }
