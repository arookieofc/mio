/** window.api.browser members behind a page's mute state and its paired-viewer mirror. */
export type BrowserPageAudioApi = {
  setPageAudioMuted: (args: { browserPageId: string; muted: boolean }) => Promise<boolean>
  onAudioStateChanged: (
    callback: (event: { browserPageId: string; audible: boolean }) => void
  ) => () => void
  /** A paired viewer muted or unmuted one of this window's pages; absent where no pairing writes it. */
  onAudioMutedChanged?: (
    callback: (event: { browserPageId: string; muted: boolean }) => void
  ) => () => void
}
