import { useMemo, useState } from 'react'
import { useDroppable, useDndContext } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type {
  ActivityBarSide,
  ActiveRightSidebarTab
} from '../../../../../shared/ui-chrome/ui-chrome-types'
import type { CheckStatus } from '../../../../../shared/github/pull-requests/pull-request-types'
import { cn } from '@/lib/class-names'
import { ContextMenu, ContextMenuTrigger } from '@/components/ui/context-menu'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { TopActivityOverflowMenu, type ActivityBarItem } from './activity-bar-buttons'
import { SortableActivityButton } from './sortable-activity-button'
import { ActivityBarPositionMenuHost } from './lazy-activity-bar-position-menu'
import { useActivityBarContextPlugin } from './use-activity-bar-context-plugin'
import { activityBarDockId } from './activity-bar-docking'

export function RightSidebarSideActivityBar({
  side,
  items,
  allItems,
  effectiveTab,
  hiddenActiveItem,
  isBotPage,
  checksStatus,
  inAppRail = false,
  onSelect,
  onUseTop,
  onMoveItem
}: {
  side: ActivityBarSide
  items: ActivityBarItem[]
  allItems: ActivityBarItem[]
  effectiveTab: ActiveRightSidebarTab | null
  hiddenActiveItem?: ActivityBarItem
  isBotPage: boolean
  checksStatus: CheckStatus | 'cancelled' | null
  inAppRail?: boolean
  onSelect: (tab: ActiveRightSidebarTab, fromKeyboard: boolean) => void
  onUseTop: () => void
  onMoveItem: (tab: ActiveRightSidebarTab, side: ActivityBarSide) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const { active, over } = useDndContext()
  const contextPlugin = useActivityBarContextPlugin()
  const [menuOpen, setMenuOpen] = useState(false)
  const dockId = activityBarDockId(side)
  const { setNodeRef } = useDroppable({ id: dockId })
  const itemIds = useMemo(() => new Set(items.map((item) => item.id)), [items])
  const empty = items.length === 0 && !hiddenActiveItem
  if (empty && !active) {
    return null
  }
  const isOver = over?.id === dockId || items.some((item) => item.id === over?.id)
  const dockAriaLabel =
    side === 'left'
      ? t('activityBar.leftTools', 'Tools on the left')
      : t('activityBar.rightTools', 'Tools on the right')

  const buttons = (
    <TooltipProvider>
      <SortableContext items={Array.from(itemIds)} strategy={verticalListSortingStrategy}>
        {items.map((item) => (
          <SortableActivityButton
            key={item.id}
            item={item}
            layout="side"
            side={side}
            inAppRail={inAppRail}
            active={effectiveTab === item.id}
            onClick={(fromKeyboard) => onSelect(item.id, fromKeyboard)}
            statusIndicator={item.id === 'checks' ? checksStatus : null}
          />
        ))}
      </SortableContext>
      {hiddenActiveItem && effectiveTab && (
        <TopActivityOverflowMenu
          items={[hiddenActiveItem]}
          activeTab={effectiveTab}
          onSelect={onSelect}
          checksStatus={checksStatus}
          arrangementItems={allItems}
          activityBarPosition="side"
          onChangeActivityBarPosition={(position) => position === 'top' && onUseTop()}
          isBotPage={isBotPage}
          inAppRail={inAppRail}
        />
      )}
    </TooltipProvider>
  )

  const positionMenu = (
    <ActivityBarPositionMenuHost
      open={menuOpen}
      currentPosition="side"
      onChangePosition={(position) => position === 'top' && onUseTop()}
      pluginKey={contextPlugin.pluginKey}
      itemId={contextPlugin.itemId}
      items={allItems}
      stripItemIds={itemIds}
      isBotPage={isBotPage}
      dockSide={side}
      onMoveItem={onMoveItem}
    />
  )

  if (inAppRail) {
    return (
      <>
        <div
          ref={setNodeRef}
          data-activity-bar-dock={side}
          className={cn(
            'pointer-events-none absolute inset-0 z-20 transition-colors',
            active &&
              (isOver ? 'bg-accent/25 ring-1 ring-inset ring-ring' : empty && 'bg-accent/15')
          )}
        />
        {!empty && (
          <>
            <div
              aria-hidden
              className="mt-2.5 mb-1.5 w-5 shrink-0 border-t border-worktree-sidebar-border"
            />
            <ContextMenu onOpenChange={setMenuOpen}>
              <ContextMenuTrigger
                asChild
                onContextMenu={contextPlugin.onContextMenu}
                onPointerDown={contextPlugin.onPointerDown}
              >
                <div
                  data-app-rail-tools-scroller=""
                  role="group"
                  aria-label={dockAriaLabel}
                  className="scrollbar-sleek flex min-h-0 w-full flex-col items-center gap-2.5 overflow-y-auto py-1"
                >
                  {buttons}
                </div>
              </ContextMenuTrigger>
              {positionMenu}
            </ContextMenu>
          </>
        )}
      </>
    )
  }

  return (
    <ContextMenu onOpenChange={setMenuOpen}>
      <ContextMenuTrigger
        asChild
        onContextMenu={contextPlugin.onContextMenu}
        onPointerDown={contextPlugin.onPointerDown}
      >
        <div
          ref={setNodeRef}
          data-activity-bar-dock={side}
          role="group"
          aria-label={dockAriaLabel}
          className={cn(
            'scrollbar-sleek flex w-10 shrink-0 flex-col items-center overflow-y-auto border-border bg-sidebar',
            side === 'left'
              ? 'order-first border-r'
              : 'order-last border-l side-activity-bar-windows-inset',
            empty &&
              (side === 'left'
                ? 'absolute inset-y-0 left-0 z-20'
                : 'absolute inset-y-0 right-0 z-20'),
            active && (isOver ? 'bg-accent ring-1 ring-inset ring-ring' : empty && 'bg-accent/50')
          )}
        >
          {buttons}
        </div>
      </ContextMenuTrigger>
      {positionMenu}
    </ContextMenu>
  )
}
