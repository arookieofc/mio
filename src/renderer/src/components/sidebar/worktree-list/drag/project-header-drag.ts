import { useCallback, useLayoutEffect, useRef } from 'react'

import type { WorktreeSidebarHeaderDropPreview } from './worktree-sidebar-header-drop-preview'
import { commitProjectHeaderDragDrop } from './project-header-drag-commit'
import {
  INITIAL_REPO_DRAG_STATE,
  PROJECT_HEADER_DRAG_THRESHOLD_PX,
  type ProjectHeaderDragSession,
  type RepoDragState,
  type RepoHeaderDragController,
  type UseRepoHeaderDragArgs
} from './project-header-drag-contract'
import { createHeaderPointerSession } from './header-pointer-session'
import { getProjectHeaderDragBucketKey } from './project-header-drop'
import { useHeaderPointerDrag } from './use-header-pointer-drag'
import { useHeaderDragBodyCursor } from './header-drag-body-cursor'
import type { Repo } from '../../../../../../shared/repository/repo-types'

function repoDragState(
  session: ProjectHeaderDragSession,
  drop: WorktreeSidebarHeaderDropPreview | null
): RepoDragState {
  return {
    draggingRepoId: session.repo.id,
    dropIndex: drop?.dropIndex ?? null,
    dropIndicatorY: drop?.dropIndicatorY ?? null
  }
}

export function useRepoHeaderDrag({
  orderedRepoIds,
  sidebarRepoHeaderIdsByBucket,
  repoById,
  getLiveRepos,
  usesProjectGroupOrdering,
  onCommitRepoOrder,
  onCommitProjectGroupOrder,
  rootProjectHeaderKeys,
  onCommitRootProjectOrder,
  getScrollContainer
}: UseRepoHeaderDragArgs): RepoHeaderDragController {
  const orderedIdsRef = useRef(orderedRepoIds)
  orderedIdsRef.current = orderedRepoIds
  const sidebarRepoHeaderIdsByBucketRef = useRef(sidebarRepoHeaderIdsByBucket)
  sidebarRepoHeaderIdsByBucketRef.current = sidebarRepoHeaderIdsByBucket
  const repoByIdRef = useRef(repoById)
  repoByIdRef.current = repoById
  const usesProjectGroupOrderingRef = useRef(usesProjectGroupOrdering)
  usesProjectGroupOrderingRef.current = usesProjectGroupOrdering
  const onCommitRepoOrderRef = useRef(onCommitRepoOrder)
  onCommitRepoOrderRef.current = onCommitRepoOrder
  // Read once: callers pass a stable store reader.
  const getLiveReposRef = useRef(getLiveRepos)
  const onCommitProjectGroupOrderRef = useRef(onCommitProjectGroupOrder)
  onCommitProjectGroupOrderRef.current = onCommitProjectGroupOrder
  const rootDragRef = useRef({ rootProjectHeaderKeys, onCommitRootProjectOrder })
  useLayoutEffect(() => {
    rootDragRef.current = { rootProjectHeaderKeys, onCommitRootProjectOrder }
  }, [rootProjectHeaderKeys, onCommitRootProjectOrder])
  const getContainerRef = useRef(getScrollContainer)
  getContainerRef.current = getScrollContainer

  const onCommit = useCallback((session: ProjectHeaderDragSession, sidebarDropIndex: number) => {
    commitProjectHeaderDragDrop({
      session,
      sidebarDropIndex,
      onCommitRootProjectOrder: rootDragRef.current.onCommitRootProjectOrder,
      orderedRepoIds: orderedIdsRef.current,
      repoById: repoByIdRef.current,
      liveRepos: getLiveReposRef.current(),
      usesProjectGroupOrdering: usesProjectGroupOrderingRef.current,
      onCommitRepoOrder: onCommitRepoOrderRef.current,
      onCommitProjectGroupOrder: onCommitProjectGroupOrderRef.current
    })
  }, [])
  const { state, armSession } = useHeaderPointerDrag({
    kind: 'repo',
    getContainerRef,
    threshold: PROJECT_HEADER_DRAG_THRESHOLD_PX,
    initialState: INITIAL_REPO_DRAG_STATE,
    draggedIdKey: 'draggingRepoId',
    makeState: repoDragState,
    onCommit
  })

  useHeaderDragBodyCursor(state.draggingRepoId)

  const onHandlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLElement>, repo: Repo) => {
      const session = createHeaderPointerSession({
        event,
        kind: 'repo',
        id: repo.id,
        rootProjectHeaderKeys: rootDragRef.current.rootProjectHeaderKeys,
        getBucketKey: () => getProjectHeaderDragBucketKey(repo),
        headerIdsByBucket: sidebarRepoHeaderIdsByBucketRef.current,
        getScrollContainer: getContainerRef.current
      })
      if (!session) {
        return
      }
      armSession({ ...session, repo })
    },
    [armSession]
  )

  return { state, onHandlePointerDown }
}
