/** A site's own color scheme; a site with none matches Mio's theme. */
export type BrowserSiteColorScheme = 'light' | 'dark'

/** How the page in a tab is shown right now, for the browser menu. */
export type BrowserPageSiteDisplay = {
  /** Null for pages no site owns; neither setting applies to them. */
  site: string | null
  zoomLevel: number
  /** False while the site uses Default Zoom. */
  siteHasZoom: boolean
  colorScheme: BrowserSiteColorScheme | null
}

export function isBrowserSiteColorScheme(value: unknown): value is BrowserSiteColorScheme {
  return value === 'light' || value === 'dark'
}
