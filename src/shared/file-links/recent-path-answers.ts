import { refreshMapEntry, trimBoundedCollection } from '../collections/bounded-collection'

export const RECENT_PATH_ANSWERS_MAX = 1024

export function readRecentPathAnswer<T>(cache: Map<string, T>, key: string): T | undefined {
  return refreshMapEntry(cache, key)
}

export function writeRecentPathAnswer<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.has(key)) {
    cache.delete(key)
  } else {
    // Bound recent answers: terminal output and chat text can name unlimited unique paths.
    trimBoundedCollection(cache, RECENT_PATH_ANSWERS_MAX - 1)
  }
  cache.set(key, value)
}
