import { useCallback, useLayoutEffect, useRef } from 'react'

import type { WorktreeSidebarHeaderDropPreview } from './worktree-sidebar-header-drop-preview'
import { commitProjectGroupHeaderDragDrop } from './project-group-header-drag-commit'
import {
  INITIAL_PROJECT_GROUP_DRAG_STATE,
  PROJECT_GROUP_HEADER_DRAG_THRESHOLD_PX,
  type ProjectGroupDragState,
  type ProjectGroupHeaderDragController,
  type ProjectGroupHeaderDragSession,
  type UseProjectGroupHeaderDragArgs
} from './project-group-header-drag-contract'
import { createHeaderPointerSession } from './header-pointer-session'
import { getProjectGroupHeaderDragBucketKey } from './project-group-header-drop'
import { useHeaderPointerDrag } from './use-header-pointer-drag'
import { shiftHeaderDrop } from './project-group-header-drag-preview'
import { useHeaderDragBodyCursor } from './header-drag-body-cursor'

export function useProjectGroupHeaderDrag({
  sidebarProjectGroupHeaderIdsByBucket,
  projectGroupById,
  onCommitProjectGroupTabOrder,
  rootProjectHeaderKeys,
  onCommitRootProjectOrder,
  getScrollContainer,
  floatingPreview = false
}: UseProjectGroupHeaderDragArgs): ProjectGroupHeaderDragController {
  const sidebarProjectGroupHeaderIdsByBucketRef = useRef(sidebarProjectGroupHeaderIdsByBucket)
  sidebarProjectGroupHeaderIdsByBucketRef.current = sidebarProjectGroupHeaderIdsByBucket
  const projectGroupByIdRef = useRef(projectGroupById)
  projectGroupByIdRef.current = projectGroupById
  const onCommitProjectGroupTabOrderRef = useRef(onCommitProjectGroupTabOrder)
  onCommitProjectGroupTabOrderRef.current = onCommitProjectGroupTabOrder
  const rootDragRef = useRef({ rootProjectHeaderKeys, onCommitRootProjectOrder })
  useLayoutEffect(() => {
    rootDragRef.current = { rootProjectHeaderKeys, onCommitRootProjectOrder }
  }, [rootProjectHeaderKeys, onCommitRootProjectOrder])
  const getContainerRef = useRef(getScrollContainer)
  getContainerRef.current = getScrollContainer
  const makeState = useCallback(
    (
      session: ProjectGroupHeaderDragSession,
      drop: WorktreeSidebarHeaderDropPreview | null
    ): ProjectGroupDragState =>
      drop
        ? { draggingGroupId: session.groupId, ...shiftHeaderDrop(floatingPreview, session, drop) }
        : { draggingGroupId: session.groupId, dropIndex: null, dropIndicatorY: null },
    [floatingPreview]
  )

  const onCommit = useCallback(
    (session: ProjectGroupHeaderDragSession, sidebarDropIndex: number) => {
      commitProjectGroupHeaderDragDrop({
        session,
        sidebarDropIndex,
        onCommitRootProjectOrder: rootDragRef.current.onCommitRootProjectOrder,
        projectGroupById: projectGroupByIdRef.current,
        onCommitProjectGroupTabOrder: onCommitProjectGroupTabOrderRef.current
      })
    },
    []
  )
  const { state, armSession } = useHeaderPointerDrag({
    kind: 'project-group',
    getContainerRef,
    threshold: PROJECT_GROUP_HEADER_DRAG_THRESHOLD_PX,
    initialState: INITIAL_PROJECT_GROUP_DRAG_STATE,
    draggedIdKey: 'draggingGroupId',
    makeState,
    onCommit
  })

  useHeaderDragBodyCursor(state.draggingGroupId !== null)

  const onHandlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>, groupId: string) => {
      const session = createHeaderPointerSession({
        event,
        kind: 'project-group',
        id: groupId,
        rootProjectHeaderKeys: rootDragRef.current.rootProjectHeaderKeys,
        getBucketKey: () => {
          const groups = projectGroupByIdRef.current
          const group = groups.get(groupId)
          return group ? getProjectGroupHeaderDragBucketKey(group, groups) : null
        },
        headerIdsByBucket: sidebarProjectGroupHeaderIdsByBucketRef.current,
        getScrollContainer: getContainerRef.current
      })
      if (!session) {
        return
      }
      armSession({ ...session, groupId })
    },
    [armSession]
  )

  return { state, onHandlePointerDown }
}
