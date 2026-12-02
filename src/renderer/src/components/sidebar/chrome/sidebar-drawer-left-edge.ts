/** Drawers track the live right edge of the workspace list. */
export function resolveSidebarDrawerLeftEdge({
  sidebarOpen,
  sidebarWidth
}: {
  sidebarOpen: boolean
  sidebarWidth: number
}): { left: number; leftCss: string } {
  return sidebarOpen
    ? { left: sidebarWidth, leftCss: `var(--workspace-sidebar-live-width, ${sidebarWidth}px)` }
    : { left: 0, leftCss: '0px' }
}
