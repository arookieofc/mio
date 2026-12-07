export type DesktopBrowserBridgeHostNotice = {
  targetId: string
  hostLabel: string
  /** False for hosts Mio created itself, whose settings are not user-editable. */
  canDisallow: boolean
}
