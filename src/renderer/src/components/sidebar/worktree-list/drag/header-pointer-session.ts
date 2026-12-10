import type { PointerEvent } from 'react'
import { isRepoHeaderActionTarget } from './project-header-drag-contract'
import { getRootProjectHeaderDragScope } from './root-project-header-drop'
import {
  measureProjectHeaderDragRects,
  type ProjectHeaderDragGeometry
} from './sidebar-header-drag-geometry'

export type HeaderPointerSession = ProjectHeaderDragGeometry & {
  sidebarHeaderIds: readonly string[]
  handleEl: HTMLElement
  pointerId: number
  startX: number
  startY: number
  latestPointerY: number
  promoted: boolean
}

export function createHeaderPointerSession({
  event: { button, target, currentTarget, pointerId, clientX, clientY },
  kind,
  id,
  rootProjectHeaderKeys,
  getBucketKey,
  headerIdsByBucket,
  getScrollContainer
}: {
  event: PointerEvent<HTMLElement>
  kind: 'repo' | 'project-group'
  id: string
  rootProjectHeaderKeys?: readonly string[]
  getBucketKey: () => string | null
  headerIdsByBucket: ReadonlyMap<string, readonly string[]>
  getScrollContainer: () => HTMLElement | null
}): HeaderPointerSession | null {
  if (button !== 0 || !(target instanceof Element)) {
    return null
  }
  const handle = target.closest(`[data-${kind}-header-drag-handle]`)
  if (
    !handle ||
    !currentTarget.contains(handle) ||
    isRepoHeaderActionTarget(target, currentTarget)
  ) {
    return null
  }
  const bucketKey = getBucketKey()
  if (bucketKey === null) {
    return null
  }
  const rootScope = getRootProjectHeaderDragScope(
    rootProjectHeaderKeys,
    `${kind === 'repo' ? 'repo' : 'group'}:${id}`,
    currentTarget
  )
  const sidebarHeaderIds = rootScope.rootProjectHeaderKeys ?? headerIdsByBucket.get(bucketKey) ?? []
  // A lone header cannot move within its bucket, so leave its collapse click alone.
  if (sidebarHeaderIds.length <= 1) {
    return null
  }
  const container = getScrollContainer()
  if (!container) {
    return null
  }
  return {
    bucketKey,
    sidebarHeaderIds,
    pointerId,
    ...rootScope,
    headerRects: measureProjectHeaderDragRects(container, kind, { bucketKey, ...rootScope }),
    handleEl: currentTarget,
    startX: clientX,
    startY: clientY,
    latestPointerY: clientY,
    promoted: false
  }
}
