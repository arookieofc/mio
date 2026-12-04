import type {
  ActivityBarSide,
  ActivityBarSideById
} from '../../../../../shared/ui-chrome/ui-chrome-types'

export function activityBarSideFor(
  id: string,
  sideById: ActivityBarSideById,
  defaultSide: ActivityBarSide
): ActivityBarSide {
  const side = sideById[id]
  return side === 'left' || side === 'right' ? side : defaultSide
}

export function activityBarDockId(side: ActivityBarSide): string {
  return `activity-bar-dock:${side}`
}

export function placeActivityInDock(
  orderedIds: readonly string[],
  id: string,
  beforeId: string | undefined,
  destination: ActivityBarSide,
  sideById: ActivityBarSideById,
  defaultSide: ActivityBarSide
): string[] {
  const remaining = orderedIds.filter((item) => item !== id)
  const index = beforeId
    ? remaining.indexOf(beforeId)
    : remaining.findLastIndex(
        (item) => activityBarSideFor(item, sideById, defaultSide) === destination
      ) + 1
  remaining.splice(index < 0 ? remaining.length : index, 0, id)
  return remaining
}
