import type { MiodTerminalCensus } from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import type { MiodRollbackResult } from '../install/miod-remote-rollback'

export function rollbackRecountRefusal(census: MiodTerminalCensus): MiodRollbackResult | null {
  const live = census.liveSessions
  if (live === 0) {
    return null
  }
  return {
    outcome: 'refused',
    code: live === null ? 'miod_rollback_census_unavailable' : 'miod_rollback_terminals_running',
    reason:
      live === null
        ? 'The server did not answer how many terminals it runs. Retry when it answers.'
        : 'A terminal opened on this server before it could be stopped; close it, then retry.'
  }
}

export const ROLLBACK_STALE_COUNT: MiodRollbackResult = {
  outcome: 'refused',
  code: 'miod_rollback_census_unavailable',
  reason: 'The terminal count went stale before the server could be stopped. Retry the rollback.'
}
