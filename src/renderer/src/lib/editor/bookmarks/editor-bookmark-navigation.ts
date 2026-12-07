import { useAppStore } from '@/store'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { captureFileExplorerOperationGuard } from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import { statRuntimePath } from '@/runtime/files/metadata/runtime-file-metadata-client'
import {
  isLineBookmark,
  useEditorBookmarks,
  type WorkspaceBookmark
} from '@/store/editor-bookmarks'
import { translate } from '@/i18n/i18n'
import { bookmarkExecutionHostId, selectedBookmarkWorkspace } from './editor-bookmark-workspace'

export function showEditorBookmarks(scope: string): boolean {
  const workspace = selectedBookmarkWorkspace()
  if (workspace?.scope !== scope) {
    return false
  }
  useAppStore.getState().openModal('editor-bookmarks', { scope, root: workspace.root })
  return true
}

export async function openEditorBookmark(
  scope: string,
  bookmark: WorkspaceBookmark,
  stillRequested: () => boolean
): Promise<void> {
  const workspace = selectedBookmarkWorkspace()
  const unavailable = () =>
    new Error(
      translate('editorBookmarks.unavailable', 'Bookmark is unavailable in this workspace.')
    )
  const relativePath = workspace ? relativePathInsideRoot(workspace.root, bookmark.path) : null
  if (
    !workspace ||
    workspace.scope !== scope ||
    !relativePath ||
    relativePath.split('/').includes('..')
  ) {
    throw unavailable()
  }
  const guard = captureFileExplorerOperationGuard(workspace.worktreeId, workspace.owner)
  const route = guard.assertCurrent()
  const stat = await statRuntimePath(
    { ...route, worktreeId: workspace.worktreeId, worktreePath: workspace.root },
    bookmark.path,
    undefined,
    { wakeWslDistro: true }
  )
  guard.assertCurrent()
  if (!stillRequested()) {
    return
  }
  const isFolder = !isLineBookmark(bookmark) && bookmark.kind === 'folder'
  if (
    stat.isDirectory !== isFolder ||
    selectedBookmarkWorkspace()?.scope !== scope ||
    !useEditorBookmarks.getState().byScope.get(scope)?.includes(bookmark)
  ) {
    throw unavailable()
  }

  const state = useAppStore.getState()
  state.closeModal()
  if (isFolder) {
    state.expandDirs(workspace.worktreeId, [bookmark.path])
    state.revealInExplorer(workspace.worktreeId, bookmark.path)
    return
  }
  const language = detectLanguage(bookmark.path)
  state.openFileForLink(
    {
      filePath: bookmark.path,
      relativePath,
      worktreeId: workspace.worktreeId,
      language,
      mode: 'edit',
      runtimeEnvironmentId: route.target.kind === 'environment' ? route.target.environmentId : null
    },
    {
      executionHostId: bookmarkExecutionHostId(route),
      suppressActiveRuntimeFallback: route.target.kind === 'local'
    },
    null,
    (shown) => {
      if (shown && isLineBookmark(bookmark) && selectedBookmarkWorkspace()?.scope === scope) {
        if (language === 'markdown') {
          useAppStore.getState().setMarkdownViewMode(shown.fileId, 'source')
        }
        useEditorBookmarks.setState({
          pendingReveal: {
            scope,
            id: bookmark.id,
            viewId: shown.viewStateId,
            expires: Date.now() + 30_000
          }
        })
      }
    }
  )
}
