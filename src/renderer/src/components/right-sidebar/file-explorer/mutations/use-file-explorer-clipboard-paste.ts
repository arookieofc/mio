import { useRef } from 'react'
import { toast } from 'sonner'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'
import {
  captureWorkspaceSelection,
  isWorkspaceSelected
} from '@/lib/workspace/ownership/active-workspace-host'
import { useAppStore } from '@/store'
import { relativePathInsideRoot } from '../../../../../../shared/file-access/cross-platform-path'
import { validateNativeFileDropPaths } from '../../../../../../shared/file-import/native-file-drop'
import { captureFileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'
import type { DirCache, FileExplorerOperationOwner, TreeNode } from '../tree/file-explorer-types'
import type { FileExplorerRowProjection } from '../tree/file-explorer-row-projection'
import { useExplorerTransferDialog } from './use-explorer-transfer-dialog'
import { parentDirForWatchPath } from '../watching/file-explorer-watch-path'
import { importFileExplorerPaths, reportFileExplorerImportProblems } from './file-explorer-import'

function createClipboardFilePathsReader() {
  let filePaths: Promise<string[]> | undefined
  return () => {
    filePaths ??= window.api.ui.readClipboardFilePaths()
    return filePaths
  }
}

export type PasteFileExplorerClipboard = (node?: TreeNode | null) => boolean

function useFileExplorerClipboardPaste({
  worktreeId,
  worktreePath,
  displayRootPath,
  owner,
  pasteExplorerItems,
  refreshDir
}: {
  worktreeId: string | null
  worktreePath: string | null
  displayRootPath: string | null
  owner?: FileExplorerOperationOwner
  pasteExplorerItems: (
    destination: string,
    readFilePaths: () => Promise<string[]>,
    assertCurrent: () => void
  ) => Promise<boolean>
  refreshDir: (path: string) => Promise<void>
}): PasteFileExplorerClipboard | undefined {
  const t = useTranslate()
  const pasting = useRef(false)
  if (
    isWebClientLocation() ||
    !worktreeId ||
    !worktreePath ||
    !displayRootPath ||
    !owner ||
    owner.kind === 'unresolved'
  ) {
    return undefined
  }

  return (node) => {
    if (node?.outsideProject || (node?.isDirectory && node.isSymlink)) {
      return false
    }
    const destinationDir = node
      ? node.isDirectory
        ? node.path
        : parentDirForWatchPath(node.path)
      : displayRootPath
    const relativePath = relativePathInsideRoot(displayRootPath, destinationDir)
    if (relativePath === null || relativePath.split('/').includes('..')) {
      return false
    }
    if (pasting.current) {
      return true
    }
    pasting.current = true

    const selection = captureWorkspaceSelection(useAppStore.getState())
    const paste = async (): Promise<void> => {
      if (selection.worktreeId !== worktreeId) {
        return
      }
      const guard = captureFileExplorerOperationGuard(
        worktreeId,
        node ? node.operationOwner : owner
      )
      const readFilePaths = createClipboardFilePathsReader()
      const assertCurrent = () => {
        guard.assertCurrent()
        if (!isWorkspaceSelected(useAppStore.getState(), selection)) {
          throw new Error(t('fileExplorerPaste.workspaceChanged', 'The active workspace changed.'))
        }
      }
      if (await pasteExplorerItems(destinationDir, readFilePaths, assertCurrent)) {
        return
      }
      if (owner.kind === 'ssh') {
        toast.info(
          t('fileExplorerPaste.directSsh', 'Cut files from this workspace to move them here.')
        )
        return
      }
      const paths = await readFilePaths()
      if (!isWorkspaceSelected(useAppStore.getState(), selection)) {
        return
      }
      if (!paths.length) {
        toast.info(t('fileExplorerPaste.empty', 'The clipboard does not contain files.'))
        return
      }
      if (validateNativeFileDropPaths(paths).status === 'rejected') {
        throw new Error(t('fileExplorerPaste.tooManyFiles', 'Copy fewer items and try again.'))
      }
      const results = await importFileExplorerPaths(
        { destinationDir, guard, worktreeId, worktreePath },
        [...new Set(paths)]
      )
      reportFileExplorerImportProblems(results)
      const first = results.find((item) => item.status === 'imported')
      if (!first) {
        return
      }
      try {
        guard.assertCurrent()
        await refreshDir(destinationDir)
        guard.assertCurrent()
      } catch {
        return
      }
      const state = useAppStore.getState()
      if (isWorkspaceSelected(state, selection)) {
        state.revealInExplorer(worktreeId, first.destPath)
      }
    }

    let progress: ReturnType<typeof toast.loading> | undefined
    const revealProgress = window.setTimeout(() => {
      progress = toast.loading(t('fileExplorerPaste.inProgress', 'Pasting files…'))
    }, 300)
    void paste()
      .catch((error) => {
        toast.error(
          extractIpcErrorMessage(error, t('fileExplorerPaste.failed', 'Could not paste files.'))
        )
      })
      .finally(() => {
        pasting.current = false
        window.clearTimeout(revealProgress)
        if (progress !== undefined) {
          toast.dismiss(progress)
        }
      })
    return true
  }
}

export function useExplorerTransfer({
  workspaceId,
  worktreeId,
  rowProjection,
  dirCache,
  selectedPaths,
  ...paste
}: Omit<Parameters<typeof useFileExplorerClipboardPaste>[0], 'pasteExplorerItems'> & {
  workspaceId: string | null
  rowProjection: FileExplorerRowProjection
  dirCache: Record<string, DirCache>
  selectedPaths: Set<string>
}) {
  const transfer = useExplorerTransferDialog({
    workspaceId,
    root: paste.worktreePath,
    rowProjection,
    dirCache,
    selectedPaths
  })
  const pasteFiles = useFileExplorerClipboardPaste({
    ...paste,
    worktreeId,
    pasteExplorerItems: transfer.pasteExplorerItems
  })
  const clipboard = pasteFiles
    ? {
        pasteFiles,
        copyFiles: transfer.copyFiles,
        cutFiles: transfer.cutFiles,
        clearCut: transfer.clearCut
      }
    : undefined
  return { transfer, pasteFiles, clipboard }
}
