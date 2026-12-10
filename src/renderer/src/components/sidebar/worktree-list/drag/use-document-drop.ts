import { commitSidebarNativeDrop } from './sidebar-drop-commit'
import { useEffect } from 'react'
import type React from 'react'
import type { WorktreeSidebarDragSession } from './worktree-sidebar-drag-autoscroll'
import type { WorktreeDropCommitContext } from './drop-commit-context'

// Capture outside-sidebar drops before other handlers can consume the in-flight session.
export function useWorktreeDocumentDrop(args: {
  ctx: WorktreeDropCommitContext
  worktreeDragSessionRef: React.MutableRefObject<WorktreeSidebarDragSession | null>
}): void {
  const { ctx, worktreeDragSessionRef } = args
  const { clearWorktreeDrag } = ctx

  useEffect(() => {
    const handleDocumentDrop = (event: DragEvent): void => {
      const session = worktreeDragSessionRef.current
      if (!session) {
        return
      }
      if (!ctx.refreshWorktreeDragSession()) {
        clearWorktreeDrag()
        return
      }
      commitSidebarNativeDrop({
        ctx,
        event,
        drag: session,
        container: ctx.scrollRef.current,
        clearWorktreeDrag,
        stopReorderPropagation: true
      })
    }

    document.addEventListener('drop', handleDocumentDrop, true)
    return () => document.removeEventListener('drop', handleDocumentDrop, true)
  }, [clearWorktreeDrag, ctx, worktreeDragSessionRef])

  useEffect(() => {
    const handleDocumentDragEnd = (): void => {
      if (worktreeDragSessionRef.current) {
        clearWorktreeDrag()
      }
    }

    document.addEventListener('dragend', handleDocumentDragEnd, true)
    return () => document.removeEventListener('dragend', handleDocumentDragEnd, true)
  }, [clearWorktreeDrag, worktreeDragSessionRef])

  useEffect(() => {
    const handleVisibilityChange = (): void => {
      if (document.visibilityState !== 'visible' && worktreeDragSessionRef.current) {
        clearWorktreeDrag()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [clearWorktreeDrag, worktreeDragSessionRef])
}
