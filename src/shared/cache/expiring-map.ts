import { trimBoundedCollection } from '../collections/bounded-collection'

type ExpiringMapEntry = { expiresAt: number } | number

function mapEntryExpiresAt(entry: ExpiringMapEntry): number {
  return typeof entry === 'number' ? entry : entry.expiresAt
}

export function readUnexpiredMapEntry<Key, Entry extends ExpiringMapEntry>(
  cache: Map<Key, Entry>,
  key: Key,
  now = Date.now()
): Entry | undefined {
  const entry = cache.get(key)
  if (entry === undefined) {
    return undefined
  }
  if (mapEntryExpiresAt(entry) <= now) {
    cache.delete(key)
    return undefined
  }
  return entry
}

export function pruneExpiredMapEntries<Key, Entry extends ExpiringMapEntry>(
  cache: Map<Key, Entry>,
  now = Date.now()
): void {
  for (const [key, entry] of cache) {
    if (mapEntryExpiresAt(entry) <= now) {
      cache.delete(key)
    }
  }
}

export function pruneExpiringMap<Key, Entry extends ExpiringMapEntry>(
  cache: Map<Key, Entry>,
  maxEntries: number,
  now = Date.now()
): void {
  pruneExpiredMapEntries(cache, now)
  trimBoundedCollection(cache, maxEntries)
}
