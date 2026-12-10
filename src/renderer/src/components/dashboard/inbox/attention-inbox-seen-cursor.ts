import type { AwaySummarySurface } from './attention-inbox-projection'

const AWAY_SEEN_STORAGE_KEYS: Record<AwaySummarySurface, string> = {
  dashboard: 'mio.attention.away-summary.seen-at.dashboard',
  activity: 'mio.attention.away-summary.seen-at.activity'
}

function defaultStorage(): Storage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function readAwaySeenAt(
  surface: AwaySummarySurface,
  storage: Storage | null = defaultStorage()
): number | null {
  if (!storage) {
    return null
  }
  try {
    const raw = storage.getItem(AWAY_SEEN_STORAGE_KEYS[surface])
    if (!raw) {
      return null
    }
    const value = Number.parseInt(raw, 10)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export function writeAwaySeenAt(
  surface: AwaySummarySurface,
  seenAt: number,
  storage: Storage | null = defaultStorage()
): void {
  if (!storage) {
    return
  }
  try {
    storage.setItem(AWAY_SEEN_STORAGE_KEYS[surface], String(seenAt))
  } catch {
    // Unavailable storage keeps the in-memory cursor for this session.
  }
}
