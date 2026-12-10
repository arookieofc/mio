import { translate as t } from '@/i18n/i18n'
import { assertEditorFileOperationCurrent } from '@/lib/editor/file-operations/editor-file-operation-provenance'
import {
  editorMoveOwnerFromContext,
  isOpenFileOnMoveOwner
} from '@/lib/editor/file-operations/open-editor-move-owner'
import { readRuntimeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import { useAppStore } from '@/store'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../../../shared/file-access/cross-platform-path'
import { captureFileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'
import type { FileExplorerComparisonRequest } from './file-explorer-comparison-request'

export async function readFileExplorerComparison({
  worktreeId,
  root,
  nodes
}: FileExplorerComparisonRequest) {
  const state = useAppStore.getState()
  const inputs = nodes.map((node) => {
    const relativePath = relativePathInsideRoot(root, node.path)
    if (!relativePath) {
      throw new Error(t('fileCompare.scope', 'Select two files in this workspace to compare.'))
    }
    const guard = captureFileExplorerOperationGuard(worktreeId, node.operationOwner)
    const owner = editorMoveOwnerFromContext(guard.route, worktreeId)
    const path = normalizeRuntimePathForComparison(node.path)
    const drafts = new Set<string>()
    for (const file of state.openFiles) {
      if (
        file.mode !== 'edit' ||
        file.isUntitled ||
        !file.isDirty ||
        normalizeRuntimePathForComparison(file.filePath) !== path ||
        !isOpenFileOnMoveOwner(state, file, owner)
      ) {
        continue
      }
      if (file.operationProvenance) {
        assertEditorFileOperationCurrent(state, file.worktreeId, file.operationProvenance)
      }
      const draft = state.editorDrafts[file.id]
      if (draft === undefined || (drafts.size && !drafts.has(draft))) {
        throw new Error(
          t('fileCompare.drafts', 'Resolve the unsaved versions of {{path}} before comparing.', {
            path: relativePath
          })
        )
      }
      drafts.add(draft)
    }
    return { node, relativePath, guard, draft: drafts.values().next().value }
  })
  const snapshots = await Promise.all(
    inputs.map(async ({ node, relativePath, guard, draft }) => {
      const route = guard.assertCurrent()
      if (draft !== undefined) {
        return { path: node.path, relativePath, text: draft, unsaved: true }
      }
      const result = await readRuntimeFileContent({
        target: route.target,
        connectionId: route.connectionId,
        expectedSshConnectionGeneration: route.expectedSshConnectionGeneration,
        worktreeId,
        filePath: node.path,
        relativePath,
        wakeWslDistro: true
      })
      if (result.isBinary) {
        throw new Error(
          t('fileCompare.binary', '{{path}} is a binary file. Text comparison is unavailable.', {
            path: relativePath
          })
        )
      }
      return { path: node.path, relativePath, text: result.content, unsaved: false }
    })
  )
  for (const { guard } of inputs) {
    guard.assertCurrent()
  }
  const [first, second] = snapshots
  return { first, second }
}
