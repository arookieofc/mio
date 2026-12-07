import type { ConfirmationDialogContextValue } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { toast } from 'sonner'
import { basename, dirname, joinPath } from '@/lib/path'
import { commitFileExplorerOp } from '@/components/right-sidebar/file-explorer/mutations/fileExplorerUndoRedo'
import { executeOpenEditorPathMove } from '@/lib/editor/file-operations/execute-open-editor-path-move'
import {
  captureFileExplorerOperationGuard,
  getFileExplorerOperationOwner,
  type FileExplorerOperationGuard
} from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import type { FileExplorerOperationOwner } from '@/components/right-sidebar/file-explorer/tree/file-explorer-types'
import { translate } from '@/i18n/i18n'
import { runKeyedSerializedOperation } from '../../../../../shared/concurrency/keyed-serialized-operations'
import { parentDirForWatchPath } from '@/components/right-sidebar/file-explorer/watching/file-explorer-watch-path'
import { extractIpcErrorMessage } from '../../../../../shared/errors/ipc-error-message'

export { extractIpcErrorMessage }

const pendingMoves = new Map<string, Promise<void>>()

type RenameFileArgs = {
  oldPath: string
  newName: string
  worktreeId: string
  worktreePath: string
  confirmRefactor: ConfirmationDialogContextValue
  operationOwner?: FileExplorerOperationOwner
  refreshDir?: (dirPath: string) => Promise<void>
  /** The file is an open user-named document, so the rename (and its Undo) may go anywhere. */
  documentScoped?: boolean
}

export async function moveFileOnDisk(args: {
  from: string
  to: string
  worktreeId: string
  worktreePath: string
  guard: FileExplorerOperationGuard
  confirmRefactor: ConfirmationDialogContextValue
  refreshDir?: (dirPath: string) => Promise<void>
  documentScoped?: boolean
}): Promise<'moved' | 'cancelled'> {
  const { from, to, worktreeId, worktreePath, guard, documentScoped, refreshDir } = args
  const refresh = async () => {
    if (refreshDir) {
      const parents = new Set([parentDirForWatchPath(from), parentDirForWatchPath(to)])
      await Promise.all([...parents].map((dir) => refreshDir(dir)))
    }
  }
  // A multi-file drop may rewrite the same importer more than once. Preview each move after the preceding commit.
  return runKeyedSerializedOperation(
    pendingMoves,
    JSON.stringify([worktreeId, guard.route]),
    async () => {
      guard.assertCurrent()
      const { target, connectionId } = guard.route
      const refactor =
        connectionId || documentScoped
          ? null
          : await (
              await import('./refactor-file-move')
            ).prepareFileMove(
              { target, worktreeId, root: worktreePath },
              from,
              to,
              args.confirmRefactor,
              guard.assertCurrent
            )
      if (refactor === 'cancelled') {
        return 'cancelled'
      }
      const move = async (forward: boolean) => {
        guard.assertCurrent()
        await executeOpenEditorPathMove({
          context: { ...guard.route, worktreeId, worktreePath },
          mutation: refactor?.(forward),
          fromPath: forward ? from : to,
          toPath: forward ? to : from,
          worktreeId,
          worktreePath,
          documentScoped,
          assertCurrent: guard.assertCurrent
        })
      }
      await move(true)
      const replay = async (forward: boolean) => {
        await move(forward)
        await refresh()
      }
      commitFileExplorerOp({ undo: () => replay(false), redo: () => replay(true) })
      await refresh()
      return 'moved'
    }
  )
}

export async function renameFileOnDisk(args: RenameFileArgs): Promise<void> {
  const { oldPath, newName, worktreeId, refreshDir } = args
  const trimmed = newName.trim()
  const existingName = basename(oldPath)
  if (!trimmed || trimmed === existingName) {
    return
  }
  const parent = dirname(oldPath)
  try {
    await moveFileOnDisk({
      ...args,
      from: oldPath,
      to: joinPath(parent, trimmed),
      guard: captureFileExplorerOperationGuard(
        worktreeId,
        args.operationOwner ?? getFileExplorerOperationOwner(worktreeId)
      )
    })
  } catch (err) {
    toast.error(
      extractIpcErrorMessage(
        err,
        translate('components.toastFallbacks.fileRenameFailed', "Failed to rename '{{name}}'.", {
          name: existingName
        })
      )
    )
    await refreshDir?.(parent)
  }
}
