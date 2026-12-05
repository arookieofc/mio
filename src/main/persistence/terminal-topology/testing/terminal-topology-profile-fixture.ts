import { join } from 'node:path'
import { getDefaultWorkspaceSession } from '../../../../shared/mio-profiles/constants'
import { DelayedAuthority } from '../../loading-store/profile-writing/profile-state-delayed-authority-fixture'
import { Store } from '../../loading-store/store'
import { buildProfileStateCutoverFixture } from '../../profile-state-cutover-fixture'
import { ProfileStateSqliteAuthority } from '../../profile-state/profile-state-sqlite-authority'

export function emptyTerminalSessionProfile(): string {
  const state = buildProfileStateCutoverFixture()
  return JSON.stringify({
    ...state,
    // Avoid random load-minted IDs in persistence comparisons.
    settings: {
      ...state.settings,
      telemetry: { existedBeforeTelemetryRelease: true, optedIn: null, installId: 'install-1' }
    },
    workspaceSession: getDefaultWorkspaceSession(),
    workspaceSessionsByHostId: {}
  })
}

const trackedStores: Store[] = []

export async function openTopologyStore(directory: string, seed?: string): Promise<Store> {
  return (await openTopologyStoreWithAuthority(directory, seed)).store
}

// Open SQLite handles block recursive removal on Windows; every opened authority is tracked for teardown.
const openTopologyAuthorities = new Set<DelayedAuthority>()

/** Expose authority so tests can inject write failures. */
export async function openTopologyStoreWithAuthority(
  directory: string,
  seed?: string
): Promise<{ store: Store; authority: DelayedAuthority }> {
  const inner = new ProfileStateSqliteAuthority(join(directory, 'profile-state.db'), 'topology')
  if (seed) {
    inner.writeSerializedState(Buffer.from(seed))
  }
  const authority = new DelayedAuthority(inner)
  openTopologyAuthorities.add(authority)
  const store = new Store({
    dataFile: join(directory, 'mio-data.json'),
    profileStateAuthority: authority
  })
  trackedStores.push(store)
  await store.flushPendingOrThrowAsync()
  return { store, authority }
}
