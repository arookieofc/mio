import { useEffect } from 'react'
import { BookmarkMinus, BookmarkPlus } from 'lucide-react'
import { ContextMenuItem } from '@/components/ui/context-menu'
import { useTranslate } from '@/i18n/use-translate'
import { selectedBookmarkWorkspace } from '@/lib/editor/bookmarks/editor-bookmark-workspace'
import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import {
  isLineBookmark,
  loadEditorBookmarks,
  updateEditorBookmarks,
  useEditorBookmarks,
  type WorkspaceBookmark
} from '@/store/editor-bookmarks'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../../../shared/file-access/cross-platform-path'
import { createNonSecureContextUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import type { TreeNode } from '../tree/file-explorer-types'

function bookmarkScopeForNode(state: AppState, sourceWorkspaceId: string | null, node: TreeNode) {
  const workspace = selectedBookmarkWorkspace(state)
  if (
    !workspace ||
    workspace.worktreeId !== sourceWorkspaceId ||
    node.outsideProject ||
    node.isSymlink ||
    JSON.stringify(workspace.owner) !== JSON.stringify(node.operationOwner) ||
    !relativePathInsideRoot(workspace.root, node.path)
  ) {
    return null
  }
  return workspace.scope
}

export function FileExplorerBookmarkMenuItem({
  node,
  sourceWorkspaceId = null
}: {
  node: TreeNode
  sourceWorkspaceId?: string | null
}) {
  const t = useTranslate()
  const scope = useAppStore((state) => bookmarkScopeForNode(state, sourceWorkspaceId, node))
  const pathKey = normalizeRuntimePathForComparison(node.path)
  const kind = node.isDirectory ? 'folder' : 'file'
  const matches = (mark: WorkspaceBookmark) =>
    !isLineBookmark(mark) &&
    mark.kind === kind &&
    normalizeRuntimePathForComparison(mark.path) === pathKey
  const bookmark = useEditorBookmarks((state) =>
    scope ? state.byScope.get(scope)?.find(matches) : undefined
  )
  useEffect(() => {
    if (scope) {
      loadEditorBookmarks(scope)
    }
  }, [scope])

  if (!scope) {
    return null
  }
  const toggle = () => {
    if (bookmarkScopeForNode(useAppStore.getState(), sourceWorkspaceId, node) !== scope) {
      return
    }
    updateEditorBookmarks(scope, (marks) => {
      if (bookmark) {
        return marks.filter((mark) => mark.id !== bookmark.id)
      }
      return marks.some(matches)
        ? marks
        : [...marks, { id: createNonSecureContextUuid(), path: node.path, kind }]
    })
  }

  return (
    <ContextMenuItem onSelect={toggle}>
      {bookmark ? <BookmarkMinus /> : <BookmarkPlus />}
      {bookmark
        ? t('editorBookmarks.removeCurrent', 'Remove Bookmark')
        : t('editorBookmarks.addCurrent', 'Add Bookmark')}
    </ContextMenuItem>
  )
}
