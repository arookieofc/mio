import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import {
  captureWorkspaceSelection,
  isWorkspaceSelected,
  type WorkspaceSelection
} from '@/lib/workspace/ownership/active-workspace-host'
import { getFileExplorerCachedNode } from '../tree/file-explorer-cached-node'
import type { FileExplorerRowProjection } from '../tree/file-explorer-row-projection'
import type { DirCache, TreeNode } from '../tree/file-explorer-types'
import { relativePathInsideRoot } from '../../../../../../shared/file-access/cross-platform-path'
import {
  NATIVE_FILE_DROP_MAX_PATH_BYTES,
  validateNativeFileDropPaths
} from '../../../../../../shared/file-import/native-file-drop'
import {
  prepareExplorerTransfer,
  type ExplorerTransferKind,
  type ExplorerTransferRequest
} from './file-explorer-transfer-destination'

type TransferSelection = { request: ExplorerTransferRequest; selection: WorkspaceSelection }
type ClipboardSelection = TransferSelection & {
  paths: Set<string>
  text: string
  written: Promise<boolean>
}

export function useExplorerTransferDialog({
  workspaceId,
  root,
  rowProjection,
  dirCache,
  selectedPaths
}: {
  workspaceId?: string | null
  root?: string | null
  rowProjection: FileExplorerRowProjection
  dirCache?: Record<string, DirCache>
  selectedPaths: Set<string>
}) {
  const t = useTranslate()
  const [dialog, setDialog] = useState<
    (TransferSelection & { clipboard?: ClipboardSelection }) | null
  >(null)
  const [clipboard, setClipboard] = useState<ClipboardSelection | null>(null)
  const pendingClipboard = useRef<ClipboardSelection | null>(null)
  const pendingWrite = useRef(Promise.resolve(false))

  function prepare(node: TreeNode, kind: ExplorerTransferKind): TransferSelection | null {
    const selection = captureWorkspaceSelection(useAppStore.getState())
    if (!workspaceId || !root || selection.worktreeId !== workspaceId) {
      return null
    }
    const nodes = selectedPaths.has(node.path)
      ? Array.from(selectedPaths, (path) =>
          getFileExplorerCachedNode(rowProjection, dirCache, path)
        )
      : [node]
    const known = nodes.filter((entry) => entry != null)
    if (known.length !== nodes.length) {
      toast.error(t('explorerMove.source', 'Select items inside the same workspace.'))
      return null
    }
    try {
      return {
        request: prepareExplorerTransfer(workspaceId, root, known, kind),
        selection
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t('explorerMove.failed', 'The item could not be moved.')
      )
      return null
    }
  }

  function open(node: TreeNode) {
    const prepared = prepare(node, 'move')
    if (prepared) {
      setDialog(prepared)
    }
  }

  function clearClipboard() {
    if (!pendingClipboard.current) {
      return false
    }
    pendingClipboard.current = null
    setClipboard(null)
    return true
  }

  function copyToClipboard(node: TreeNode, kind: ExplorerTransferKind) {
    const prepared = prepare(node, kind)
    if (!prepared) {
      return false
    }
    const paths = prepared.request.roots.map((item) => item.path)
    if (validateNativeFileDropPaths(paths).status === 'rejected') {
      toast.error(
        kind === 'copy'
          ? t('explorerCopy.tooMany', 'Select fewer items and try again.')
          : t('explorerCut.tooMany', 'Cut fewer items and try again.')
      )
      return true
    }
    const text = paths.join('\n')
    const written = pendingWrite.current
      .then(async () => {
        if (pendingClipboard.current !== entry) {
          return false
        }
        await window.api.ui.writeClipboardText(text)
        return true
      })
      .catch(() => {
        if (pendingClipboard.current === entry) {
          clearClipboard()
          toast.error(
            kind === 'copy'
              ? t(
                  'explorerCopy.clipboardFailed',
                  'Could not copy the selected items to the clipboard.'
                )
              : t('explorerCut.failed', 'Could not cut the selected items.')
          )
        }
        return false
      })
    const entry = { ...prepared, paths: new Set(paths), text, written }
    pendingWrite.current = written
    pendingClipboard.current = entry
    setClipboard(entry)
    return true
  }

  async function pasteExplorerItems(
    destination: string,
    readFilePaths: () => Promise<string[]>,
    assertCurrent: () => void
  ): Promise<boolean> {
    const entry = pendingClipboard.current
    if (!entry) {
      return false
    }
    const written = await entry.written
    if (!written || pendingClipboard.current !== entry) {
      return true
    }
    const paths = await readFilePaths()
    const text = paths.length
      ? null
      : await window.api.ui
          .readClipboardText({ maxBytes: NATIVE_FILE_DROP_MAX_PATH_BYTES * 2 })
          .catch(() => null)
    if (pendingClipboard.current !== entry) {
      return true
    }
    if (text?.replace(/\r\n/g, '\n') !== entry.text.replace(/\r\n/g, '\n')) {
      clearClipboard()
      return false
    }
    assertCurrent()
    const folder = relativePathInsideRoot(entry.request.root, destination)
    if (folder === null || !isCurrent(entry)) {
      toast.info(t('explorerCut.workspace', 'Paste these items in their original workspace.'))
      return true
    }
    entry.request.assertCurrent()
    setDialog({ ...entry, request: { ...entry.request, initialFolder: folder }, clipboard: entry })
    return true
  }

  function onTransferred(result: { completed: string[]; total: number; message?: string }) {
    const moving = dialog?.request.kind === 'move'
    if (moving && dialog.clipboard === pendingClipboard.current && result.completed.length > 0) {
      clearClipboard()
    }
    if (result.completed.length !== result.total) {
      const counts = { moved: result.completed.length, total: result.total }
      toast.warning(
        moving
          ? t('explorerMove.partial', 'Moved {{moved}} of {{total}} items.', counts)
          : t('explorerCopy.partial', 'Copied {{moved}} of {{total}} items.', counts),
        { description: result.message }
      )
    }
    const first = result.completed[0]
    const state = useAppStore.getState()
    if (first && workspaceId && dialog && isWorkspaceSelected(state, dialog.selection)) {
      state.revealInExplorer(workspaceId, first)
    }
  }

  function isCurrent(entry: TransferSelection) {
    return (
      entry.request.worktreeId === workspaceId &&
      entry.request.root === root &&
      isWorkspaceSelected(useAppStore.getState(), entry.selection)
    )
  }

  return {
    request: dialog && isCurrent(dialog) ? dialog.request : null,
    open,
    copyFiles: (node: TreeNode) => copyToClipboard(node, 'copy'),
    cutFiles: (node: TreeNode) => copyToClipboard(node, 'move'),
    cutPaths:
      clipboard?.request.kind === 'move' && isCurrent(clipboard) ? clipboard.paths : undefined,
    clearCut: () => pendingClipboard.current?.request.kind === 'move' && clearClipboard(),
    pasteExplorerItems,
    onTransferred,
    close: () => setDialog(null)
  }
}
