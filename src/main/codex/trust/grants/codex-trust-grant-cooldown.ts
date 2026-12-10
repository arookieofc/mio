import type { CodexAppServerHostKey } from '../../app-server/codex-app-server-capability-cache'
import { setBoundedMapEntry } from '../../../../shared/collections/bounded-collection'

// Use legacy trust during the host cooldown so a hung server cannot delay every pane.
export const CODEX_TRUST_GRANT_TRANSIENT_RETRY_INTERVAL_MS = 5 * 60_000
const MAX_TRANSIENT_TRUST_COOLDOWNS = 256

const retryAfterByHost = new Map<string, number>()

export function isCodexTrustGrantCoolingDown(hostKey: CodexAppServerHostKey): boolean {
  const retryAfter = retryAfterByHost.get(hostKey)
  if (retryAfter === undefined) {
    return false
  }
  if (Date.now() < retryAfter) {
    return true
  }
  retryAfterByHost.delete(hostKey)
  return false
}

export function startCodexTrustGrantCooldown(hostKey: CodexAppServerHostKey): void {
  setBoundedMapEntry(
    retryAfterByHost,
    hostKey,
    Date.now() + CODEX_TRUST_GRANT_TRANSIENT_RETRY_INTERVAL_MS,
    MAX_TRANSIENT_TRUST_COOLDOWNS
  )
}

export function clearCodexTrustGrantCooldown(hostKey: CodexAppServerHostKey): void {
  retryAfterByHost.delete(hostKey)
}
