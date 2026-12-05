import { getBrowserPageIdleDiscard } from './browser-page-idle-discard'
import type { BrowserGuestWebContents } from './browser-guest-surface-types'
import { BrowserError } from '../browser-error'
import { isAgentRpcCaller } from '../../runtime/rpc/callers/rpc-caller-identity'
import { getActiveRpcCaller } from '../../runtime/rpc/callers/active-call'
import './manager/registration/browser-guest-discard-protection'
import { waitForBrowserGuestLoad } from './browser-guest-load'
import { claims, pages, renewHeldThrottle, type Claim } from './browser-page-memory-state'
import { forgetBrowserPageAttach, guestLoads } from './browser-page-attach'
export {
  prepareBrowserPageAttach,
  admitBrowserPageAttach,
  isBrowserPageAttachMarker,
  associateBrowserPageAttach,
  startBrowserPageAttach,
  hasPendingBrowserPageAttach
} from './browser-page-attach'
import { noteBrowserPageClosed } from './browser-page-partition-presence'

export function claimBrowserMemoryPage(
  pageId: string,
  ownership: 'agent' | 'operation' = 'agent'
): () => void {
  let claim = claims.get(pageId)
  if (!claim) {
    claim = { held: false, operations: 0 }
    claims.set(pageId, claim)
  }
  const wasHeld = claim.held
  claim.operations++
  if (ownership === 'agent' && pages.has(pageId) && isAgentRpcCaller(getActiveRpcCaller())) {
    claim.held = true
  }
  const page = pages.get(pageId)
  if (page) {
    renewHeldThrottle(page)
    if (!wasHeld && claim.held) {
      page.invalidation?.notify()
    }
  }
  let released = false
  return () => {
    if (released) {
      return
    }
    released = true
    claim.operations--
    const current = pages.get(pageId)
    if (!claim.operations && current?.claim === claim) {
      current.invalidation?.notify()
    }
    if (
      !claim.operations &&
      !pages.has(pageId) &&
      claim.pendingRendererId === undefined &&
      claims.get(pageId) === claim
    ) {
      claims.delete(pageId)
    }
  }
}

export function retainBrowserMemoryPageForAgent(
  pageId: string,
  creator?: { id?: number; isDestroyed(): boolean }
): void {
  if (!isAgentRpcCaller(getActiveRpcCaller()) || creator?.isDestroyed()) {
    return
  }
  const claim: Claim = claims.get(pageId) ?? { held: false, operations: 0 }
  const wasHeld = claim.held
  if (creator && !pages.has(pageId)) {
    claim.pendingRendererId = creator.id
  }
  claim.held = true
  claims.set(pageId, claim)
  const page = pages.get(pageId)
  if (page) {
    renewHeldThrottle(page)
    if (!wasHeld) {
      page.invalidation?.notify()
    }
  }
}

export function isRetiredBrowserGuest(pageId: string, guestId: number): boolean {
  return pages.get(pageId)?.retired.has(guestId) === true
}

export function closeBrowserMemoryPage(pageId: string): void {
  getBrowserPageIdleDiscard().close(pageId)
  const page = pages.get(pageId)
  claims.delete(pageId)
  if (!page) {
    return
  }
  page.releaseThrottle?.()
  forgetBrowserPageAttach(page)
  page.history = null
  pages.delete(pageId)
  noteBrowserPageClosed(page.partition)
  for (const retired of page.retired.values()) {
    if (!retired.guest.isDestroyed()) {
      retired.guest.close({ waitForBeforeUnload: false })
    }
  }
}

export function browserMemoryGeneration(pageId: string): number | undefined {
  return pages.get(pageId)?.generation
}

export async function waitForBrowserPageReady(
  pageId: string,
  guest: BrowserGuestWebContents,
  recoverFromLoadError = false
): Promise<void> {
  if (isRetiredBrowserGuest(pageId, guest.id)) {
    throw new BrowserError('browser_no_tab', 'The browser page is restoring')
  }
  const page = pages.get(pageId)
  const load = guestLoads.get(guest)
  if (load) {
    try {
      await load
    } catch (error) {
      if (!recoverFromLoadError) {
        throw error
      }
    }
  } else if (page?.history && !recoverFromLoadError) {
    throw new BrowserError(
      'browser_navigation_failed',
      'The browser page could not be restored. Try reloading it.'
    )
  } else if (guest.isLoadingMainFrame()) {
    await waitForBrowserGuestLoad(guest)
  }
}
