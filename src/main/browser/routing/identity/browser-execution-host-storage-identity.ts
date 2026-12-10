import type { BrowserNetworkExecutionHost } from '../../../../shared/browser/client-hosting/browser-network-execution-host'

const STORAGE_IDENTITY_VERSION = 1
const STORAGE_IDENTITY_TAG = 'mio-browser-execution-host-storage'

/** Persist storage across reconnects; route fencing keys contain per-boot values. */
export function browserNetworkExecutionHostStorageIdentity(
  host: BrowserNetworkExecutionHost,
  authorityStorageKey: string
): string {
  if (host.kind === 'native') {
    return browserAuthorityExecutionHostStorageIdentity(authorityStorageKey)
  }
  if (host.kind === 'wsl') {
    return storageIdentity(['authority-wsl', authorityStorageKey, host.distro])
  }
  // Durable record IDs change on re-pair/re-add; connection epochs must not change storage.
  return storageIdentity(['ssh', host.targetId])
}

export function browserAuthorityExecutionHostStorageIdentity(authorityStorageKey: string): string {
  return storageIdentity(['authority', authorityStorageKey])
}

function storageIdentity(components: readonly string[]): string {
  return JSON.stringify([STORAGE_IDENTITY_TAG, STORAGE_IDENTITY_VERSION, ...components])
}
