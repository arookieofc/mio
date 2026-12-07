import { Text } from '@codemirror/state'
import { OpenIdeaEditorDocument } from '@/components/editor/codemirror/openidea-editor-document'
import { outlineSymbols } from '@/components/editor/codemirror/editor-outline-symbols'
import { queryOpenIdeaDocumentView } from '@/components/editor/codemirror/openidea-document-view-query'
import { captureDrafts } from '@/components/editor/codemirror/openidea-workspace-drafts'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import {
  captureWorkspaceSelection,
  isWorkspaceSelected
} from '@/lib/workspace/ownership/active-workspace-host'
import { readRuntimeFilePreview } from '@/runtime/files/reads/runtime-file-read-client'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../../../shared/file-access/cross-platform-path'
import { toLf } from '../../../../../../shared/editor/saving/editor-end-of-line'
import { captureFileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'
import type { TreeNode } from './file-explorer-types'

export async function readFileExplorerOutline(
  node: TreeNode,
  worktreeId: string,
  root: string,
  current: () => boolean
) {
  const relativePath = relativePathInsideRoot(root, node.path)
  if (!relativePath || !current()) {
    return null
  }
  const guard = captureFileExplorerOperationGuard(worktreeId, node.operationOwner)
  const { target } = guard.route
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const workspace = { target, worktreeId, root }
  const selection = captureWorkspaceSelection(useAppStore.getState())
  const pairing = environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  const pathKey = normalizeRuntimePathForComparison(node.path)
  const paths = new Set([pathKey])
  function assertCurrent() {
    guard.assertCurrent()
    if (
      !current() ||
      selection.worktreeId !== worktreeId ||
      !isWorkspaceSelected(useAppStore.getState(), selection) ||
      (environmentId && getRuntimeEnvironmentRevision(environmentId) !== pairing)
    ) {
      throw new Error('The workspace connection changed')
    }
  }
  async function readSource() {
    assertCurrent()
    const draft = () => captureDrafts(workspace, paths).get(pathKey)?.text
    const unsaved = draft()
    if (unsaved !== undefined) {
      return toLf(unsaved)
    }
    const file = await readRuntimeFilePreview(
      { target, worktreeId, worktreePath: root, expectedEnvironmentPairingRevision: pairing },
      node.path
    )
    assertCurrent()
    const latest = draft()
    return latest !== undefined ? toLf(latest) : file.isBinary ? null : toLf(file.content)
  }
  const source = await readSource()
  if (source === null || source.length > 1_000_000) {
    return null
  }
  const doc = Text.of(source.split('\n'))
  const document = new OpenIdeaEditorDocument(() => ({
    filePath: node.path,
    workspaceRoot: root,
    worktreeId,
    source: { runtimeEnvironmentId: environmentId }
  }))
  try {
    const reply = await queryOpenIdeaDocumentView(
      document,
      doc,
      { kind: 'outline', background: true },
      () => {
        try {
          assertCurrent()
          return true
        } catch {
          return false
        }
      }
    )
    assertCurrent()
    if (reply?.reply?.kind !== 'outline') {
      return null
    }
    return {
      symbols: outlineSymbols(doc, reply.reply.items),
      async open(offset: number) {
        if ((await readSource()) !== source) {
          return false
        }
        assertCurrent()
        const line = doc.lineAt(offset)
        openEditorSource(node.path, line.number, offset - line.from + 1, workspace)
        return true
      }
    }
  } finally {
    document.close()
  }
}
