import type { ProcessTreeKillScope } from '@mio/process-host/process-tree-kill-gate'
import { recordCoalescedDurableCrashBreadcrumb } from '../breadcrumbs/durable-crash-breadcrumb'

// Reports see only kills recorded in Electron main; remote-host rings and uninstrumented paths are absent.
// An empty count does not prove Mio issued no kill.

export type SelfInitiatedTreeKillScope = ProcessTreeKillScope | 'win-pty-job'

export type SelfInitiatedTreeKill = {
  pid: number
  site: string
  scope: SelfInitiatedTreeKillScope
  at: number
}

// Window close can burst past 30 group kills, so retain more than the sibling ring.
const MAX_TRACKED_SELF_KILLS = 32

// Allow recent causes more lookback; later kills may be teardown reacting to the death.
export const SELF_TREE_KILL_LOOKBACK_MS = 5_000

// Coalesce routine group/job teardown so bursts cannot flood breadcrumbs and forced disk flushes.
const GROUP_KILL_COALESCE_MS = 60_000

let selfInitiatedKills: SelfInitiatedTreeKill[] = []

// A recycled PID can redirect taskkill; groups and jobs contain only their assigned processes.
function isPidAddressedTreeKill(scope: SelfInitiatedTreeKillScope): boolean {
  return scope === 'win-taskkill-tree'
}

// Preserve the newest evidence; evict older group/job teardown before PID-addressed kills.
function evictOneSelfInitiatedTreeKill(): void {
  const lastCandidate = selfInitiatedKills.length - 1
  const oldestGroupKill = selfInitiatedKills.findIndex(
    (kill, index) => index < lastCandidate && !isPidAddressedTreeKill(kill.scope)
  )
  selfInitiatedKills.splice(Math.max(oldestGroupKill, 0), 1)
}

export function recordSelfInitiatedTreeKill({
  pid,
  site,
  scope,
  at = Date.now()
}: {
  pid: number
  site: string
  scope: SelfInitiatedTreeKillScope
  at?: number
}): void {
  if (!Number.isInteger(pid) || pid <= 0) {
    return
  }
  selfInitiatedKills.push({ pid, site, scope, at })
  while (selfInitiatedKills.length > MAX_TRACKED_SELF_KILLS) {
    evictOneSelfInitiatedTreeKill()
  }
  // Durable spans survive renderer kills; details retain individual kills from coalesced bursts.
  recordCoalescedDurableCrashBreadcrumb({
    name: 'self_tree_kill',
    data: { pid, site, scope },
    coalesceKey: `${scope}\u0000${site}`,
    minIntervalMs: isPidAddressedTreeKill(scope)
      ? SELF_TREE_KILL_LOOKBACK_MS
      : GROUP_KILL_COALESCE_MS
  })
}

/** Record a refused attempt to target Mio's own Chromium process. */
export function recordRefusedOwnChromiumTreeKill(target: {
  pid: number
  site: string
  scope: SelfInitiatedTreeKillScope
}): void {
  // Coalesce retries by PID while keeping distinct targets separate.
  recordCoalescedDurableCrashBreadcrumb({
    name: 'self_tree_kill_refused_own_chromium',
    data: target,
    coalesceKey: `${target.site}\u0000${target.pid}`,
    minIntervalMs: SELF_TREE_KILL_LOOKBACK_MS
  })
}
