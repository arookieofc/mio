import type { RemoteFileLocator } from '../file-access/remote-file-locator'

/** A file on a paired runtime that the desktop streams to a viewer by byte range. */
export type RemoteFilePreviewAddress = {
  environmentId: string
  /** Runtime worktree selector, e.g. 'id:wt-1'. */
  worktree: string
  expectedEnvironmentPairingRevision?: number
} & RemoteFileLocator
