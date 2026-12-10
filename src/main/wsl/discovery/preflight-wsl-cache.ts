import { trimBoundedCollection } from '../../../shared/collections/bounded-collection'
import { pruneExpiredMapEntries } from '../../../shared/cache/expiring-map'

export function prunePreflightWslCache(
  cached: Map<string, { expiresAt: number }>,
  latestRuns: Map<string, number>,
  now: number,
  maxEntries: number
): void {
  pruneExpiredMapEntries(cached, now)
  while (cached.size > maxEntries) {
    const oldest = cached.keys().next().value
    if (oldest === undefined) {
      break
    }
    cached.delete(oldest)
    latestRuns.delete(oldest)
  }
  trimBoundedCollection(latestRuns, maxEntries)
}
