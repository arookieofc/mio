// Row and catalog fetching for one paired-server entry: serialized refresh coalescing,
// generation validation across contact gaps, and revision bumps per answer.
import type { ServerEntry } from './paired-server-rows-state'
import type { MobileDesktopRelayHosts } from '../../mobile-desktop-relay/mobile-desktop-relay-hosts'
import {
  SERVER_WORKTREE_LIMIT,
  WorktreePsReplySchema,
  stampServerWorktreeRows
} from '../../mobile-desktop-relay/server-worktree-fetch'
import { fetchPairedServerCatalog } from '../../../../shared/sidebar-list/catalog/paired-server-catalog'

export type PairedServerFetchHost = {
  servers: ReadonlyMap<string, ServerEntry>
  unconfirm(entry: ServerEntry): void
  bumpRevision(): void
}

export async function fetchPairedServerEntryUntilCurrent(
  host: PairedServerFetchHost,
  hosts: MobileDesktopRelayHosts,
  entry: ServerEntry
): Promise<void> {
  do {
    entry.refreshAgain = false
    await fetchPairedServerEntry(host, hosts, entry)
  } while (entry.refreshAgain && host.servers.get(entry.environmentId) === entry)
}

async function fetchPairedServerEntry(
  host: PairedServerFetchHost,
  hosts: MobileDesktopRelayHosts,
  entry: ServerEntry
): Promise<void> {
  const { contactGeneration } = entry
  const call = async (method: string, params?: unknown) =>
    hosts.call({ environmentId: entry.environmentId }, method, params, {
      // Readers consume cached rows, so use the normal transport deadline to accept slow answers while bounding hung calls.
      expected: entry.identity
    })
  // Only on contact, ready, a replay or reposChanged, which every catalog write announces.
  const readCatalog = entry.catalogStale
  entry.catalogStale = false
  const [response, catalog] = await Promise.all([
    call('worktree.ps', {
      limit: SERVER_WORKTREE_LIMIT,
      supportsWorktreeVisibilitySourceDefaults: true
    }).catch(() => null), // An unreachable server keeps its last rows.
    readCatalog
      ? fetchPairedServerCatalog(entry.environmentId, call, entry.catalog).catch(() => null)
      : null
  ])
  // Discard replies from pairings replaced or removed while fetching.
  if (host.servers.get(entry.environmentId) !== entry) {
    return
  }
  if (catalog) {
    entry.catalog = catalog
    host.bumpRevision()
  } else if (readCatalog) {
    entry.catalogStale = true
  }
  const reply = response?.ok ? WorktreePsReplySchema.safeParse(response.result) : null
  if (!reply?.success) {
    host.unconfirm(entry)
    return
  }
  entry.rows = stampServerWorktreeRows(entry.environmentId, reply.data.worktrees)
  // An answer from before a contact gap may keep its rows, but cannot vouch for them now.
  entry.confirmed = entry.inContact && entry.contactGeneration === contactGeneration
  // Every answer moves the revision: rows carry activity that changes without a catalog event.
  host.bumpRevision()
}
