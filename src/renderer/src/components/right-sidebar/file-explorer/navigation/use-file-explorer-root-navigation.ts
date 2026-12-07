import { useCallback, useState } from 'react'
import { useAppStore } from '@/store/index'
import {
  getExplorerFolderFocusChoice,
  getExplorerFolderFocusOptions,
  resolveExplorerDisplayRootChoice,
  type ExplorerRootOption
} from './file-explorer-display-root'
import { FILE_EXPLORER_FULL_ROOT } from '../../../../../../shared/file-listing/file-explorer-display-root'
import type { TreeNode } from '../tree/file-explorer-types'
import { getFileExplorerOperationOwner } from './file-explorer-operation-owner'

type FolderFocus = {
  worktreeId: string | null
  worktreePath: string | null
  value: string
  returnTo?: string
}

export function useFileExplorerRootNavigation(
  worktreeId: string | null,
  worktreePath: string | null,
  sparseOptions: ExplorerRootOption[] | null,
  savedRoot: string | undefined
) {
  // The caller remounts the Explorer when the execution owner changes.
  const [focus, setFocus] = useState<FolderFocus | null>(null)
  const currentFocus =
    focus?.worktreeId === worktreeId && focus.worktreePath === worktreePath ? focus : null
  const hasFolderFocus = currentFocus !== null
  const choice = currentFocus?.value ?? resolveExplorerDisplayRootChoice(sparseOptions, savedRoot)
  const options = getExplorerFolderFocusOptions(
    sparseOptions,
    currentFocus?.returnTo ?? currentFocus?.value
  )
  const selectRoot = (value: string): void => {
    const state = useAppStore.getState()
    if (
      !worktreeId ||
      worktreeId !== state.activeWorktreeId ||
      !options?.some((option) => option.value === value)
    ) {
      return
    }
    state.clearPendingExplorerReveal()
    if (
      (!currentFocus || value !== FILE_EXPLORER_FULL_ROOT) &&
      sparseOptions?.some((option) => option.value === value)
    ) {
      setFocus(null)
      state.setExplorerDisplayRootForWorktree(worktreeId, value)
    } else {
      setFocus({ worktreeId, worktreePath, value })
    }
  }
  const focusFolder = (node: TreeNode): boolean => {
    const state = useAppStore.getState()
    const value = worktreePath && getExplorerFolderFocusChoice(worktreePath, node)
    if (
      !value ||
      worktreeId !== state.activeWorktreeId ||
      JSON.stringify(getFileExplorerOperationOwner(worktreeId)) !==
        JSON.stringify(node.operationOwner)
    ) {
      return false
    }
    state.clearPendingExplorerReveal()
    setFocus({ worktreeId, worktreePath, value })
    return true
  }
  const revealOutsideRoot = useCallback(() => {
    const state = useAppStore.getState()
    if (
      !worktreeId ||
      state.activeWorktreeId !== worktreeId ||
      choice === FILE_EXPLORER_FULL_ROOT
    ) {
      return
    }
    if (!hasFolderFocus) {
      state.setExplorerDisplayRootForWorktree(worktreeId, FILE_EXPLORER_FULL_ROOT)
    }
    setFocus({ worktreeId, worktreePath, value: FILE_EXPLORER_FULL_ROOT, returnTo: choice })
  }, [worktreeId, worktreePath, choice, hasFolderFocus])

  const returnRoot = options?.find((option) => option.value === currentFocus?.returnTo) ?? null
  return { choice, options, selectRoot, focusFolder, revealOutsideRoot, returnRoot }
}
