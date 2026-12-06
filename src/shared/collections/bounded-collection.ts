type BoundedCollection<K> = {
  readonly size: number
  keys(): IterableIterator<K>
  delete(key: K): boolean
}

export function trimBoundedCollection<K>(
  collection: BoundedCollection<K>,
  maxEntries: number
): void {
  while (collection.size > maxEntries) {
    const oldest = collection.keys().next().value
    if (oldest === undefined) {
      break
    }
    collection.delete(oldest)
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

export function addBoundedSetEntry<T>(set: Set<T>, value: T, maxEntries: number): void {
  set.delete(value)
  set.add(value)
  trimBoundedCollection(set, maxEntries)
}
