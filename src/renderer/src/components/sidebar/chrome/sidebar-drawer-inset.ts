/** The space between a companion drawer and the window edge. */
export function resolveSidebarDrawerInset({
  sidebarOpen,
  sidebarWidth,
  railWidth
}: {
  sidebarOpen: boolean
  sidebarWidth: number
  railWidth: number
}): string {
  const listLeftCss = `var(--workspace-sidebar-live-width, ${sidebarWidth}px)`
  if (!sidebarOpen) {
    return `${railWidth}px`
  }
  return railWidth > 0 ? `calc(${railWidth}px + ${listLeftCss})` : listLeftCss
}
