// Remote PTY banners are workspace-keyed; SSH listener scans are connection-scoped.

import type { PortForwardEntry } from '../../shared/remote-runtime/ssh/ssh-types'
import type { Store } from '../persistence/loading-store/store'
import { splitWorktreeId } from '../../shared/worktree/id'
import {
  advertisedUrlWatcher,
  type AdvertisedUrl,
  type AdvertisedUrlWatcher
} from './advertised-url-watcher'

/** Union connection workspaces because SSH scans cover the whole connection. */
export function getWorktreeIdsForConnection(
  store: Pick<Store, 'getRepos' | 'getAllWorktreeMeta'>,
  connectionId: string
): string[] {
  const matchingRepoIds = new Set<string>()
  for (const repo of store.getRepos()) {
    if (repo.connectionId === connectionId) {
      matchingRepoIds.add(repo.id)
    }
  }
  if (matchingRepoIds.size === 0) {
    return []
  }
  const allMeta = store.getAllWorktreeMeta()
  const result: string[] = []
  for (const worktreeId in allMeta) {
    if (!Object.hasOwn(allMeta, worktreeId)) {
      continue
    }
    const parsed = splitWorktreeId(worktreeId)
    if (parsed && matchingRepoIds.has(parsed.repoId)) {
      result.push(worktreeId)
    }
  }
  return result
}

type EnrichmentTarget = { advertisedUrl?: string; advertisedProtocol?: 'http' | 'https' }

function applyAdvertisedUrl<T extends object>(
  target: T,
  found: AdvertisedUrl
): T & EnrichmentTarget {
  // Broadcast subscribers share inputs; enrichment must not mutate them.
  return { ...target, advertisedUrl: found.origin, advertisedProtocol: found.protocol }
}

export function enrichSshForwardEntries(
  entries: readonly PortForwardEntry[],
  worktreeIds: readonly string[],
  watcher: Pick<AdvertisedUrlWatcher, 'lookupBest'> = advertisedUrlWatcher
): PortForwardEntry[] {
  if (worktreeIds.length === 0 || entries.length === 0) {
    return [...entries]
  }
  // Persisted forwards supply no live PID proof; detected-port reconciliation handles eviction.
  return entries.map((entry) => {
    const found = watcher.lookupBest(worktreeIds, entry.remotePort)
    return found ? applyAdvertisedUrl(entry, found) : entry
  })
}
