export function pruneExpiringMap<Key, Entry extends { expiresAt: number }>(
  cache: Map<Key, Entry>,
  maxEntries: number,
  now = Date.now()
): void {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(key)
    }
  }
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) {
      return
    }
    cache.delete(oldest)
  }
}
