import { openEditorFilesOnHost } from '@/lib/editor/file-operations/editor-language-host'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { useAppStore } from '@/store'
import type { CodeLocation } from '@/store/code-intelligence/code-intelligence-types'
import { workspaceReferenceRelativePath } from '@/store/code-intelligence/workspace-reference-search'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { parseOpenIdeaLibraryPath } from '../../../../../shared/editor/openidea-library-path'
import { readEditorLibrarySource } from '../loading/editor-library-source-read'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import type { RuntimeFileReadResult } from '../../../../../shared/file-content/runtime-file-read'

export type SourceLocationSnippet = {
  lines: { number: number; text: string }[]
  draft: boolean
}

function previewLines(text: string, line: number, radius: number) {
  const lines = text.split(/\r\n|\r|\n/, line + radius)
  if (line < 1 || line > lines.length) {
    return []
  }
  const from = Math.max(0, line - 1 - radius)
  return lines.slice(from).map((line, index) => ({
    number: from + index + 1,
    text: line.length > 1200 ? `${line.slice(0, 1200)}…` : line
  }))
}

export async function loadSourceLocationPreview(
  workspace: EditorSourceWorkspace,
  pairingRevision: number | undefined,
  location: CodeLocation,
  radius: number,
  signal: AbortSignal
): Promise<SourceLocationSnippet | null> {
  const library = parseOpenIdeaLibraryPath(location.filePath)
  if (library) {
    const source = await readEditorLibrarySource(
      {
        filePath: location.filePath,
        worktreeId: workspace.worktreeId,
        runtimeEnvironmentId:
          workspace.target.kind === 'environment' ? workspace.target.environmentId : null,
        readOnly: true
      },
      signal
    )
    return source.loadError
      ? null
      : { lines: previewLines(source.content, location.line, radius), draft: false }
  }
  const relativePath = workspaceReferenceRelativePath(workspace.root, location.filePath)
  if (!relativePath) {
    return null
  }

  const pathKey = normalizeRuntimePathForComparison(location.filePath)
  const drafts = useAppStore.getState().editorDrafts
  const matchingDrafts = new Set(
    openEditorFilesOnHost(workspace.target, workspace.root, workspace.worktreeId)
      .filter((file) => normalizeRuntimePathForComparison(file.filePath) === pathKey)
      .flatMap((file) => (file.id in drafts ? [drafts[file.id]] : []))
  )
  if (matchingDrafts.size > 1) {
    return null
  }
  const draft = matchingDrafts.values().next().value
  if (draft !== undefined) {
    return { lines: previewLines(draft, location.line, radius), draft: true }
  }

  const result = await callRuntimeRpc<RuntimeFileReadResult>(
    workspace.target,
    'files.read',
    { worktree: toRuntimeWorktreeSelector(workspace.worktreeId), relativePath },
    { wake: false, expectedEnvironmentPairingRevision: pairingRevision, signal }
  )
  return { lines: previewLines(result.content, location.line, radius), draft: false }
}
