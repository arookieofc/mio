import { useState, type ComponentProps } from 'react'
import { cn } from '@/lib/class-names'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { RightSidebarTopActivityBar } from './right-sidebar-top-activity-bar'
import type { ActivityBarItem } from './activity-bar-buttons'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { TopActivityOverflowMenu } from './activity-bar-buttons'
import { SortableActivityButton } from './sortable-activity-button'
import { ActivityBarPositionMenuHost } from './lazy-activity-bar-position-menu'
import { useActivityBarContextPlugin } from './use-activity-bar-context-plugin'

type SideActivityBarProps = Pick<
  ComponentProps<typeof RightSidebarTopActivityBar>,
  | 'hiddenActiveItem'
  | 'effectiveTab'
  | 'checksStatus'
  | 'activityBarPosition'
  | 'onChangeActivityBarPosition'
  | 'isBotPage'
> & {
  visibleItems: ActivityBarItem[]
  orderedItems: ActivityBarItem[]
  activeTab: ActivityBarItem['id'] | null
  onLeft: boolean
  onSelect: ComponentProps<typeof RightSidebarTopActivityBar>['onSelectTab']
}
export function RightSidebarSideActivityBar({
  visibleItems,
  orderedItems,
  hiddenActiveItem,
  effectiveTab,
  activeTab,
  onLeft,
  onSelect,
  checksStatus,
  activityBarPosition,
  onChangeActivityBarPosition,
  isBotPage
}: SideActivityBarProps): React.JSX.Element {
  const contextPlugin = useActivityBarContextPlugin()
  const [sideContextMenuOpen, setSideContextMenuOpen] = useState(false)
  const sideActivityBarIcons = visibleItems.map((item) => (
    <SortableActivityButton
      key={item.id}
      item={item}
      layout="side"
      active={activeTab === item.id}
      onClick={(fromKeyboard) => onSelect(item.id, fromKeyboard)}
      statusIndicator={item.id === 'checks' ? checksStatus : null}
    />
  ))

  return (
    <ContextMenu onOpenChange={setSideContextMenuOpen}>
      <ContextMenuTrigger
        asChild
        onContextMenu={contextPlugin.onContextMenu}
        onPointerDown={contextPlugin.onPointerDown}
      >
        <div
          className={cn(
            'flex w-10 shrink-0 flex-col items-center bg-sidebar border-border',
            !onLeft && 'border-l side-activity-bar-windows-inset'
          )}
        >
          <TooltipProvider>
            <SortableContext
              items={visibleItems.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              {sideActivityBarIcons}
            </SortableContext>
            {hiddenActiveItem && (
              <TopActivityOverflowMenu
                items={[hiddenActiveItem]}
                activeTab={effectiveTab}
                onSelect={onSelect}
                checksStatus={checksStatus}
                arrangementItems={orderedItems}
                activityBarPosition={activityBarPosition}
                onChangeActivityBarPosition={onChangeActivityBarPosition}
                isBotPage={isBotPage}
              />
            )}
          </TooltipProvider>
        </div>
      </ContextMenuTrigger>
      <ActivityBarPositionMenuHost
        open={sideContextMenuOpen}
        currentPosition={activityBarPosition}
        onChangePosition={onChangeActivityBarPosition}
        pluginKey={contextPlugin.pluginKey}
        itemId={contextPlugin.itemId}
        items={orderedItems}
        isBotPage={isBotPage}
      />
    </ContextMenu>
  )
}
