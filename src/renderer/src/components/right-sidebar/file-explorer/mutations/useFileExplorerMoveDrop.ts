import { useCallback } from 'react'
import { toast } from 'sonner'
import { basename, dirname, joinPath } from '@/lib/path'
import { extractIpcErrorMessage, moveFileOnDisk } from '@/lib/editor/file-operations/rename-file'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import {
  isPathInsideOrEqual,
  normalizeRuntimePathForComparison
} from '../../../../../../shared/file-access/cross-platform-path'
import type { FileExplorerOperationOwner } from '../tree/file-explorer-types'
import { captureFileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'
import { translate } from '@/i18n/i18n'

type UseFileExplorerMoveDropParams = {
  worktreePath: string | null
  activeWorktreeId: string | null
  refreshDir: (dirPath: string) => Promise<void>
  getOperationOwnerForPath: (path: string) => FileExplorerOperationOwner | undefined
  setDropTargetDir: (dir: string | null) => void
}

export function useFileExplorerMoveDrop({
  worktreePath,
  activeWorktreeId,
  refreshDir,
  getOperationOwnerForPath,
  setDropTargetDir
}: UseFileExplorerMoveDropParams): (sourcePath: string, destDir: string) => void {
  const confirmRefactor = useConfirmationDialog()
  return useCallback(
    (sourcePath: string, destDir: string) => {
      if (!worktreePath || !activeWorktreeId) {
        return
      }
      const fileName = basename(sourcePath),
        sourceDir = dirname(sourcePath)

      setDropTargetDir(null)

      if (
        normalizeRuntimePathForComparison(sourceDir) ===
          normalizeRuntimePathForComparison(destDir) ||
        isPathInsideOrEqual(sourcePath, destDir)
      ) {
        return
      }

      const run = async (): Promise<void> => {
        try {
          const guard = captureFileExplorerOperationGuard(
            activeWorktreeId,
            getOperationOwnerForPath(sourcePath)
          )
          await moveFileOnDisk({
            from: sourcePath,
            to: joinPath(destDir, fileName),
            worktreeId: activeWorktreeId,
            worktreePath,
            guard,
            confirmRefactor,
            refreshDir
          })
        } catch (err) {
          toast.error(
            extractIpcErrorMessage(
              err,
              translate('components.toastFallbacks.fileMoveFailed', "Failed to move '{{name}}'.", {
                name: fileName
              })
            )
          )
        }
      }
      void run()
    },
    [
      worktreePath,
      activeWorktreeId,
      refreshDir,
      getOperationOwnerForPath,
      setDropTargetDir,
      confirmRefactor
    ]
  )
}
