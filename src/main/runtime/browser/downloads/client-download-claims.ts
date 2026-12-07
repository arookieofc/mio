// A paired desktop's download that a feature claims when it begins (the desktop says which page and
// document started it). Claimed bytes stay in this host's memory and go only to that feature, never
// to the workspace; anything unclaimed takes the ordinary workspace path, untouched.

export type ClientDownloadStart = {
  browserPageId: string
  workspaceId: string
  pageHostGeneration: number
  filename: string
  documentUrl: string
  /** An agent's `download` on the page asked for it (the desktop marks it). */
  agentDownload?: boolean
}

export type ClientDownloadClaim = {
  maxBytes: number
  /** Shown on the desktop as where the download went. */
  label: string
  /** Receives the whole download, or why it never arrived; called exactly once. */
  take(download: { bytes: Buffer } | { reason: string }): Promise<void>
  /** The final write is acknowledged only once `take` finishes, and fails the download if it throws. */
  confirmsTake?: boolean
}

export type ClientDownloadClaimant = (start: ClientDownloadStart) => ClientDownloadClaim | null

// Claimed transfers already handed over or dropped: their late chunks must never reach the workspace.

export function setClientDownloadClaimant(next: ClientDownloadClaimant | null): void {
  void next
}

// An agent's `download --path`: the page's next download, before any other claimant sees it.
