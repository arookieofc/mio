import { useCallback, type RefObject } from 'react'
import type { WorktreeDropCommitContext } from './drop-commit-context'
import {
  applyWorktreeDropPreview,
  clearWorktreeDropPreview,
  type WorktreePointerDrag
} from './row-state'
import { getPointerDropStatusTarget } from './status-target'
import type { WorktreeDragRuntime } from './use-runtime'
import type { WorktreeDragSession } from './use-session'
import {
  cancelWorktreeSidebarAutoscroll,
  scrollWorktreeSidebarDragFrame,
  useWorktreeSidebarAutoscrollLoop
} from './use-worktree-sidebar-autoscroll'

type WorktreeDragAutoscrollArgs = {
  session: WorktreeDragSession
  runtime: WorktreeDragRuntime
  scrollRef: RefObject<HTMLDivElement | null>
  markScrollMovement: () => void
} & (
  | { ctx: WorktreeDropCommitContext; schedulePointerFrame?: never }
  | { ctx?: never; schedulePointerFrame: (drag: WorktreePointerDrag) => void }
)

// Native drags emit no moves at stationary edges; refresh the preview from the last point each frame.
export function useWorktreeDragAutoscroll({
  ctx,
  schedulePointerFrame,
  session,
  runtime,
  scrollRef,
  markScrollMovement
}: WorktreeDragAutoscrollArgs): () => void {
  const {
    nativeAutoscrollClock,
    pointerAutoscrollClock,
    nativeLatestPointRef,
    worktreePointerDragRef,
    cancelWorktreeNativeAutoscroll,
    clearWorktreeDrag,
    setWorktreeDragState
  } = runtime
  const clock = ctx ? nativeAutoscrollClock : pointerAutoscrollClock

  const advance = useCallback(
    (frameTime: number) => {
      const drag = ctx ? null : worktreePointerDragRef.current
      const point = ctx
        ? nativeLatestPointRef.current
        : drag?.active
          ? { clientX: drag.currentX, clientY: drag.currentY }
          : null
      const container = scrollRef.current
      const dragSession = session.worktreeDragSessionRef.current
      if (!point || !container || !dragSession) {
        if (ctx) {
          cancelWorktreeNativeAutoscroll()
        } else {
          cancelWorktreeSidebarAutoscroll(clock)
        }
        return false
      }
      if (!scrollWorktreeSidebarDragFrame(container, point, clock, frameTime, markScrollMovement)) {
        return true
      }
      if (!session.refreshWorktreeDragSession()) {
        clearWorktreeDrag()
        return false
      }
      if (!ctx) {
        if (drag) {
          schedulePointerFrame(drag)
        }
        return true
      }

      const { clientX, clientY } = point
      const drop = ctx.computeWorktreeDrop(clientY)
      if (drop) {
        setWorktreeDragState((prev) => applyWorktreeDropPreview(prev, drop, { pointerY: clientY }))
        return true
      }
      const target = getPointerDropStatusTarget({ container, x: clientX, y: clientY })
      const statusDrop = target.status
        ? ctx.computeWorktreeStatusDrop({
            pointerY: clientY,
            status: target.status,
            draggedKeys: dragSession.reorderDraggedKeys
          })
        : null
      if (statusDrop) {
        setWorktreeDragState((prev) =>
          applyWorktreeDropPreview(prev, statusDrop, { pointerY: clientY })
        )
        return false
      }
      setWorktreeDragState((prev) => clearWorktreeDropPreview(prev, { pointerY: null }))
      return true
    },
    [
      cancelWorktreeNativeAutoscroll,
      clearWorktreeDrag,
      clock,
      ctx,
      markScrollMovement,
      nativeLatestPointRef,
      schedulePointerFrame,
      scrollRef,
      session,
      setWorktreeDragState,
      worktreePointerDragRef
    ]
  )

  return useWorktreeSidebarAutoscrollLoop(clock, advance)
}
