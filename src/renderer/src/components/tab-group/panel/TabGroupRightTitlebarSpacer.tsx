import { useAppStore } from '@/store'
import { selectWorkspaceSidebarSide } from '@/app-shell/workspace-mode'
import { selectAppRailWidth } from '../../app-rail/app-rail-layout'

export function TabGroupRightTitlebarSpacer(): React.JSX.Element {
  const projectsOnRight = useAppStore(selectWorkspaceSidebarSide) === 'right'
  const railWidth = useAppStore(selectAppRailWidth)
  const toggleInset = useAppStore((s) => (s.activityBarPosition === 'top' ? 40 : 0))
  return (
    <div
      className="shrink-0 right-sidebar-header-no-drag"
      style={{
        width: projectsOnRight
          ? `max(0px, calc(var(--window-controls-width, 0px) - ${railWidth}px))`
          : `calc(${toggleInset}px + var(--window-controls-width, 0px))`
      }}
    />
  )
}
