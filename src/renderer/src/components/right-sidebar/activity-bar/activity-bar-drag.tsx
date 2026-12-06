import { createPortal } from 'react-dom'
import {
  DragOverlay,
  pointerWithin,
  useDndContext,
  type CollisionDetection,
  type DragEndEvent
} from '@dnd-kit/core'
import { useAppStore } from '@/store'
import type { ActivityBarSide } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { activityBarDockId, activityBarSideFor, placeActivityInDock } from './activity-bar-docking'
import { moveStripActivity, reorderActivityOrders } from './activity-bar-arrangement'
import type { ActivityBarItem } from './activity-bar-buttons'

export const dockCollisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  const dock = ({ id }: { id: string | number }): boolean =>
    id === activityBarDockId('left') || id === activityBarDockId('right')
  return hits.filter((hit) => !dock(hit)).concat(hits.filter(dock))
}

export function finishActivityBarDrag(
  { active, over }: DragEndEvent,
  visibleItems: ActivityBarItem[],
  topStripIds: ReadonlySet<string> | null,
  defaultSide: ActivityBarSide,
  isBotPage: boolean
): void {
  if (!over || active.id === over.id) {
    return
  }
  const item = visibleItems.find((entry) => entry.id === active.id)
  if (!item) {
    return
  }
  const state = useAppStore.getState()
  const ids = visibleItems.map((entry) => entry.id)
  const sideById = state.activityBarSideById
  let next: string[] | null
  if (topStripIds) {
    next = moveStripActivity(ids, topStripIds, item.id, String(over.id))
  } else {
    const overItem = visibleItems.find((entry) => entry.id === over.id)
    const sideOf = (id: string): ActivityBarSide => activityBarSideFor(id, sideById, defaultSide)
    const destination = overItem
      ? sideOf(overItem.id)
      : over.id === activityBarDockId('left')
        ? 'left'
        : over.id === activityBarDockId('right')
          ? 'right'
          : null
    if (!destination) {
      return
    }
    const origin = sideOf(item.id)
    next =
      origin === destination && overItem
        ? moveStripActivity(
            ids,
            new Set(ids.filter((id) => sideOf(id) === origin)),
            item.id,
            overItem.id
          )
        : placeActivityInDock(ids, item.id, overItem?.id, destination, sideById, defaultSide)
    if (origin !== destination) {
      state.setActivityBarSide(item.id, destination)
    }
  }
  if (!next) {
    return
  }
  const order = reorderActivityOrders(
    { order: state.activityBarOrder, botOrder: state.activityBarBotOrder },
    isBotPage,
    next
  )
  if (isBotPage) {
    state.setActivityBarBotOrder(order.botOrder)
  } else {
    state.setActivityBarOrder(order.order)
  }
}

export function SideActivityDragOverlay({
  items
}: {
  items: ActivityBarItem[]
}): React.ReactPortal {
  const { active } = useDndContext()
  const item = items.find((candidate) => candidate.id === active?.id)
  const Icon = item?.icon
  return createPortal(
    <DragOverlay dropAnimation={null}>
      {item && Icon ? (
        <div className="pointer-events-none flex items-center gap-2 rounded-md border border-border bg-popover px-2 py-1.5 text-xs text-popover-foreground shadow-floating">
          <Icon size={16} />
          {item.title}
        </div>
      ) : null}
    </DragOverlay>,
    document.body
  )
}
