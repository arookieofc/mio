export function readAppliedMarkers(storageKey: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : []
  } catch {
    return []
  }
}

export function writeAppliedMarker(storageKey: string, maxMarkers: number, marker: string): void {
  const markers = [...readAppliedMarkers(storageKey).filter((entry) => entry !== marker), marker]
  try {
    localStorage.setItem(storageKey, JSON.stringify(markers.slice(-maxMarkers)))
  } catch {
    // Unavailable storage: the next startup re-applies, which only re-finds its copies.
  }
}
