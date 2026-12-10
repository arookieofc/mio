/** Read workspace-owned local/remote disk over editor channels for mio-preview://grant/path; render remote HTML in local webviews without remote-browsing routing. */
export const DOC_PREVIEW_SCHEME = 'mio-preview'

/** Why: non-persistent and its own partition — preview bytes never share storage with user browsing or workspace browser profiles. */
export const DOC_PREVIEW_PARTITION = 'mio-doc-preview'

export type DocPreviewLinkModifiers = {
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
}

export type DocPreviewExternalLink = {
  url: string
  grantId?: string
  modifiers?: DocPreviewLinkModifiers
}
/** Unreadable files still return HTTP bodies that the guest paints; deliver failure reasons out-of-band to the shell. */
export type DocPreviewFileFailureReason =
  | 'authorization-required'
  | 'too-large'
  | 'unsupported-asset'
  | 'unreadable'

export type DocPreviewFileFailure = {
  grantId: string
  relativePath: string
  reason: DocPreviewFileFailureReason
}

/** Omit page-authored download paths from app chrome; a forged entry-document path could otherwise hide the page behind its error panel. */
export type DocPreviewDownloadBlocked = {
  grantId: string
  reason: 'download-blocked'
}

export type DocPreviewFailure = DocPreviewFileFailure | DocPreviewDownloadBlocked

/** Prefix-test even malformed document-authored URLs/titles so grant-bearing text cannot escape simply by failing URL parsing. */
export function isDocPreviewUrl(candidate: string): boolean {
  return candidate.trimStart().toLowerCase().startsWith(`${DOC_PREVIEW_SCHEME}://`)
}
