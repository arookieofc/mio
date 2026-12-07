/** How an extension reached this machine; store installs own their folder, unpacked ones never do. */
export type BrowserExtensionSource = 'webstore' | 'unpacked'

/** What Settings shows for one extension in one browser profile. */
export type BrowserExtensionListing = {
  id: string
  name: string
  version: string
  source: BrowserExtensionSource
  path: string
  enabled: boolean
  /** Why data URL: the renderer CSP does not load chrome-extension: images. */
  iconDataUrl: string | null
  hasOptionsPage: boolean
  permissions: string[]
  /** Why the last load in this profile failed; null once a load succeeds. */
  loadError: string | null
  /** A store update held until the user allows the access it adds. */
  heldUpdateVersion: string | null
}

export type BrowserExtensionListResult = {
  /** False until Mio restarts with the experimental setting on. */
  active: boolean
  extensions: BrowserExtensionListing[]
}

/** App-owned failures the renderer words itself; `error` stays English for CLI, extension APIs and logs. */
export type BrowserExtensionFailure =
  | { reason: 'support-disabled' }
  | { reason: 'invalid-web-store-input' }
  | { reason: 'profile-unavailable' }
  | { reason: 'already-added'; name: string }

export type BrowserExtensionActionResult =
  | { ok: true }
  | { ok: false; error: string; failure?: BrowserExtensionFailure }

export type BrowserExtensionListParams = { profileId?: string }
/** What the CLI lists: no icon data or permission lists, which would bloat agent context. */
export type BrowserExtensionSummary = Pick<
  BrowserExtensionListing,
  'id' | 'name' | 'version' | 'source' | 'path' | 'enabled' | 'loadError'
>
export type BrowserExtensionSummaryListResult = {
  active: boolean
  extensions: BrowserExtensionSummary[]
}
export type BrowserExtensionReloadParams = { extensionId?: string; path?: string }
export type BrowserExtensionReloadResult = { extensionId: string }
