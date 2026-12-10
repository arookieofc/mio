import { readFile, unlink } from 'node:fs/promises'
import { getLegacyViewerPath } from './linear-credential-paths'
import type { LinearViewer } from '../../../shared/linear/workspace-types'

let cachedLegacyViewer: LinearViewer | null = null
let legacyViewerLoadedFromDisk = false
let legacyViewerCacheGeneration = 0
let pendingLegacyViewerLoad: Promise<LinearViewer | null> | null = null

async function readLegacyViewerFromDisk(): Promise<LinearViewer | null> {
  try {
    const raw = await readFile(getLegacyViewerPath(), { encoding: 'utf-8' })
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') {
      return null
    }
    const displayName = 'displayName' in parsed ? parsed.displayName : undefined
    const organizationName = 'organizationName' in parsed ? parsed.organizationName : undefined
    if (typeof displayName !== 'string' || typeof organizationName !== 'string') {
      return null
    }
    const email = 'email' in parsed ? parsed.email : undefined
    const organizationId = 'organizationId' in parsed ? parsed.organizationId : undefined
    const organizationUrlKey =
      'organizationUrlKey' in parsed ? parsed.organizationUrlKey : undefined
    return {
      displayName,
      email: typeof email === 'string' ? email : null,
      organizationId: typeof organizationId === 'string' ? organizationId : undefined,
      organizationName,
      organizationUrlKey: typeof organizationUrlKey === 'string' ? organizationUrlKey : undefined
    }
  } catch {
    return null
  }
}

export async function getLegacyViewer(): Promise<LinearViewer | null> {
  if (legacyViewerLoadedFromDisk) {
    return cachedLegacyViewer
  }
  if (pendingLegacyViewerLoad) {
    return pendingLegacyViewerLoad
  }
  const generation = legacyViewerCacheGeneration
  const load = readLegacyViewerFromDisk().then((viewer) => {
    if (legacyViewerCacheGeneration === generation) {
      cachedLegacyViewer = viewer
      legacyViewerLoadedFromDisk = true
      pendingLegacyViewerLoad = null
      return viewer
    }
    return cachedLegacyViewer
  })
  pendingLegacyViewerLoad = load
  return load
}

export async function clearLegacyViewerOnDisk(): Promise<void> {
  try {
    await unlink(getLegacyViewerPath())
  } catch {
    // Legacy viewer cleanup is best-effort when storage is absent or unavailable.
  }
}

// Keep the empty cache loaded so removal does not trigger another disk read.
export function forgetLegacyViewer(): void {
  legacyViewerCacheGeneration += 1
  pendingLegacyViewerLoad = null
  cachedLegacyViewer = null
  legacyViewerLoadedFromDisk = true
}

export function resetLegacyViewerCache(): void {
  legacyViewerCacheGeneration += 1
  pendingLegacyViewerLoad = null
  cachedLegacyViewer = null
  legacyViewerLoadedFromDisk = false
}
