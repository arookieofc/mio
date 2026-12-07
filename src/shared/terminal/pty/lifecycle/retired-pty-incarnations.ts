import { pruneExpiringMap } from '../../../cache/expiring-map'

export type RetiredPtyIncarnation = {
  incarnationId: string
  code: number
  expiresAt: number
}

const MAX_RETIRED_PTY_INCARNATIONS = 1000

/** Drop expired exit evidence and cap retained records during long-lived hosts. */
export function pruneRetiredPtyIncarnations(
  records: Map<string, RetiredPtyIncarnation>,
  now = Date.now()
): void {
  pruneExpiringMap(records, MAX_RETIRED_PTY_INCARNATIONS, now)
}
