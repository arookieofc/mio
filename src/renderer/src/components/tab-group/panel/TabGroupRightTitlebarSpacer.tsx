import { useAppStore } from '@/store'
import { selectAppRailWidth } from '../../app-rail/app-rail-layout'

export function TabGroupRightTitlebarSpacer(): React.JSX.Element {
  const railWidth = useAppStore(selectAppRailWidth)
  return (
    <div
      className="shrink-0 right-sidebar-header-no-drag"
      style={{
        width: `max(0px, calc(var(--window-controls-width, 0px) - ${railWidth}px))`
      }}
    />
  )
}
