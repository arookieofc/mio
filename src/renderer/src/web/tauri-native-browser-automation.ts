import { buildSnapshot, type RefEntry } from '../../../main/browser/cdp/snapshots/snapshot-engine'
import type { BrowserClientAutomationMethod } from '../../../shared/browser/client-hosting/browser-client-automation-protocol'
import type { BrowserSnapshotResult } from '../../../shared/browser/runtime/runtime-browser-contracts'
import { getTauriNativeBrowserPageInfo } from './tauri-native-browser-webview'
import { runTauriBrowserAutomationCommand } from './tauri-native-browser-automation-commands'
import {
  createTauriSessionCdpSender,
  ensureTauriIframeTracking,
  listTauriIframeSessions,
  retireTauriIframeSessions
} from './tauri-native-browser-iframe-sessions'
import { retireTauriBrowserIntercept } from './tauri-native-browser-automation-intercept'
import { retireTauriBrowserCdpEventsPage } from './tauri-native-browser-cdp-events'

import {
  createTauriCdpSender,
  type AutomationCommandContext
} from './tauri-native-browser-automation-cdp'

type PageAutomationState = {
  generation: number
  refs: Map<string, RefEntry>
}

const pageStates = new Map<string, PageAutomationState>()

export async function snapshotTauriBrowserPage(
  browserPageId: string,
  generation: number
): Promise<BrowserSnapshotResult> {
  const send = createTauriCdpSender(browserPageId)
  // Iframe enrichment never breaks the core snapshot: without tracking the
  // page tree still builds, and a dead pipe fails loudly one line below.
  await ensureTauriIframeTracking(browserPageId, send).catch(() => undefined)
  const iframeSessions = listTauriIframeSessions(browserPageId)
  const built = await buildSnapshot(send, iframeSessions, (sessionId) =>
    createTauriSessionCdpSender(browserPageId, sessionId)
  ).catch(() => {
    throw new Error('browser_cdp_error')
  })
  pageStates.set(browserPageId, { generation, refs: built.refMap })
  const info = getTauriNativeBrowserPageInfo(browserPageId)
  return {
    browserPageId,
    snapshot: built.snapshot,
    refs: built.refs,
    url: info?.url ?? '',
    title: info?.title ?? ''
  }
}

export function retireTauriBrowserClientAutomation(
  browserPageId: string,
  generation?: number
): void {
  const state = pageStates.get(browserPageId)
  if (!state) {
    return
  }
  if (generation !== undefined && state.generation !== generation) {
    return
  }
  pageStates.delete(browserPageId)
  retireTauriBrowserIntercept(browserPageId)
  retireTauriBrowserCdpEventsPage(browserPageId)
  retireTauriIframeSessions(browserPageId)
}

export async function ensureTauriBrowserAutomationContext(
  browserPageId: string,
  generation: number
): Promise<AutomationCommandContext> {
  const current = pageStates.get(browserPageId)
  if (!current || current.generation !== generation) {
    await snapshotTauriBrowserPage(browserPageId, generation)
  }
  const state = pageStates.get(browserPageId)
  if (!state) {
    throw new Error('browser_cdp_error')
  }
  return { browserPageId, send: createTauriCdpSender(browserPageId), refs: state.refs }
}

export async function executeTauriBrowserClientAutomation(
  browserPageId: string,
  generation: number,
  method: BrowserClientAutomationMethod,
  params: Record<string, unknown>
): Promise<unknown> {
  if (method === 'browser.snapshot') {
    return snapshotTauriBrowserPage(browserPageId, generation)
  }
  const context = await ensureTauriBrowserAutomationContext(browserPageId, generation)
  return runTauriBrowserAutomationCommand(context, method, params)
}
