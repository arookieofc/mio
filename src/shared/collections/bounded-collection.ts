type BoundedCollection<K> = {
  readonly size: number
  keys(): IterableIterator<K>
  delete(key: K): boolean
}

export function trimBoundedCollection<K>(
  collection: BoundedCollection<K>,
  maxEntries: number,
  protectedKey?: K
): void {
  while (collection.size > maxEntries) {
    const oldest = collection.keys().next()
    if (oldest.done || oldest.value === protectedKey) {
      break
    }
    collection.delete(oldest.value)
  }
}

export function setBoundedMapEntry<K, V>(
  map: Map<K, V>,
  key: K,
  value: V,
  maxEntries: number
): void {
  map.delete(key)
  map.set(key, value)
  trimBoundedCollection(map, maxEntries)
}

export function refreshMapEntry<K, V>(map: Map<K, V>, key: K): V | undefined {
  const value = map.get(key)
  if (value !== undefined) {
    setBoundedMapEntry(map, key, value, map.size)
  }
  return value
}

export function addBoundedSetEntry<T>(set: Set<T>, value: T, maxEntries: number): void {
  set.delete(value)
  set.add(value)
  trimBoundedCollection(set, maxEntries)
}
