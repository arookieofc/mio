import type {
  BrowserGuestSession,
  BrowserGuestWebContents
} from '../../browser-guest-surface-types'

// Mio's page visibility, not the native window's: a page shown in a minimized window stays visible.
const semanticVisibility = new WeakMap<BrowserGuestWebContents, boolean>()
const notificationGrants = new WeakMap<BrowserGuestSession, (pageUrl: string) => boolean>()

export function setBrowserGuestSemanticVisibility(
  guest: BrowserGuestWebContents,
  visible: boolean | null
): void {
  if (visible === null) {
    semanticVisibility.delete(guest)
  } else {
    semanticVisibility.set(guest, visible)
  }
}

/** The partition's existing permission answers; read without prompting. */
export function registerBrowserSessionNotificationGrant(
  sess: BrowserGuestSession,
  isGranted: (pageUrl: string) => boolean
): void {
  notificationGrants.set(sess, isGranted)
}
