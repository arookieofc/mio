import { useCallback, useMemo, useRef, useState } from 'react'
import type React from 'react'
import type { WorkspaceStatus } from '../../../../../../shared/worktree/types'
import { clearWorkspaceKanbanSidebarDropTargetVisual } from '../../workspace-board/drag/workspace-kanban-sidebar-drop'
import { setSidebarPointerDragDocumentStyles } from './worktree-sidebar-pointer-drag-dom'
import type {
  WorktreeSidebarDragPoint,
  WorktreeSidebarDragSession
} from './worktree-sidebar-drag-autoscroll'
import type { WorktreeSidebarDropAnchor } from './worktree-sidebar-drag-geometry'
import {
  cancelWorktreeSidebarAutoscroll,
  useWorktreeSidebarAutoscrollClock
} from './use-worktree-sidebar-autoscroll'
import {
  WORKTREE_ROW_DRAG_INITIAL_STATE,
  type WorktreePointerDrag,
  type WorktreeRowDragState
} from './row-state'

export type WorktreeDragRuntime = ReturnType<typeof useWorktreeDragRuntime>

export function useWorktreeDragRuntime(args: {
  worktreeDragSessionRef: React.MutableRefObject<WorktreeSidebarDragSession | null>
  statusDropAnchorsRef: React.MutableRefObject<Map<string, WorktreeSidebarDropAnchor>>
  onWorkspaceBoardDragPreviewCancel: () => void
}) {
  const { worktreeDragSessionRef, statusDropAnchorsRef, onWorkspaceBoardDragPreviewCancel } = args
  const [dragOverStatus, setDragOverStatus] = useState<WorkspaceStatus | null>(null)
  const [pinDragOver, setPinDragOver] = useState(false)
  const [nativeLineageDropTargetIdentity, setNativeLineageDropTargetIdentity] = useState<
    string | null
  >(null)
  const [worktreeDragState, setWorktreeDragState] = useState<WorktreeRowDragState>(
    WORKTREE_ROW_DRAG_INITIAL_STATE
  )
  const worktreePointerDragRef = useRef<WorktreePointerDrag | null>(null)
  const pointerAutoscrollClock = useWorktreeSidebarAutoscrollClock()
  const nativeAutoscrollClock = useWorktreeSidebarAutoscrollClock()
  const nativeLatestPointRef = useRef<WorktreeSidebarDragPoint | null>(null)
  const suppressWorktreeClickUntilRef = useRef(0)

  const cancelWorktreeNativeAutoscroll = useCallback(() => {
    cancelWorktreeSidebarAutoscroll(nativeAutoscrollClock)
    nativeLatestPointRef.current = null
  }, [nativeAutoscrollClock])

  const cleanupWorktreePointerDrag = useCallback(() => {
    const drag = worktreePointerDragRef.current
    cancelWorktreeSidebarAutoscroll(pointerAutoscrollClock)
    setNativeLineageDropTargetIdentity(null)
    if (!drag) {
      return
    }
    if (drag.frameId !== null) {
      window.cancelAnimationFrame(drag.frameId)
    }
    drag.preview?.remove()
    worktreePointerDragRef.current = null
    setSidebarPointerDragDocumentStyles(false)
    setDragOverStatus(null)
    setPinDragOver(false)
    clearWorkspaceKanbanSidebarDropTargetVisual()
    onWorkspaceBoardDragPreviewCancel()
  }, [onWorkspaceBoardDragPreviewCancel, pointerAutoscrollClock])

  const clearWorktreeDrag = useCallback(() => {
    cleanupWorktreePointerDrag()
    cancelWorktreeNativeAutoscroll()
    worktreeDragSessionRef.current = null
    statusDropAnchorsRef.current.clear()
    setWorktreeDragState(WORKTREE_ROW_DRAG_INITIAL_STATE)
  }, [
    cancelWorktreeNativeAutoscroll,
    cleanupWorktreePointerDrag,
    statusDropAnchorsRef,
    worktreeDragSessionRef
  ])

  // Keep handler-bundle identity stable for memoized cards until meaningful inputs change.
  return useMemo(
    () => ({
      dragOverStatus,
      setDragOverStatus,
      pinDragOver,
      setPinDragOver,
      nativeLineageDropTargetIdentity,
      setNativeLineageDropTargetIdentity,
      worktreeDragState,
      setWorktreeDragState,
      worktreePointerDragRef,
      pointerAutoscrollClock,
      nativeAutoscrollClock,
      nativeLatestPointRef,
      suppressWorktreeClickUntilRef,
      cancelWorktreeNativeAutoscroll,
      clearWorktreeDrag
    }),
    [
      cancelWorktreeNativeAutoscroll,
      clearWorktreeDrag,
      dragOverStatus,
      nativeLineageDropTargetIdentity,
      nativeAutoscrollClock,
      pinDragOver,
      pointerAutoscrollClock,
      worktreeDragState
    ]
  )
}
