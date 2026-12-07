import { getRelativePathInsideRoot } from '@/lib/path'
import { useAppStore } from '@/store/index'

export function useExplorerEditorFilePath(
  workspaceId: string | null,
  rootPath: string | null
): string | null {
  return useAppStore((state) => {
    const file = state.openFiles.find(({ id }) => id === state.activeFileId)
    return file &&
      file.worktreeId === workspaceId &&
      (file.mode === 'edit' || file.mode === 'markdown-preview') &&
      getRelativePathInsideRoot(file.filePath, rootPath)
      ? file.filePath
      : null
  })
}
