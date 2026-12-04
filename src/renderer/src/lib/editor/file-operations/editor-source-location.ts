import { isWorkspaceSelected } from '@/lib/workspace/ownership/active-workspace-host'
import { detectLanguage } from '../../../../../shared/editor-language/editor-language-detect'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../../shared/file-access/cross-platform-path'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useAppStore } from '@/store'
import { scheduleEditorLineReveal } from '@/store/slices/editor/focus/editor-focus-reveal'
import {
  openEditorFilesOnHost,
  resolveEditorHost,
  type OpenIdeaEditorContext
} from './editor-language-host'

export type EditorSourceWorkspace = {
  worktreeId: string
  root: string
  target: RuntimeClientTarget
}
export function editorSourceWorkspace(
  ctx: OpenIdeaEditorContext
): EditorSourceWorkspace | undefined {
  const target = resolveEditorHost(ctx)
  return target && ctx.worktreeId && ctx.workspaceRoot
    ? { worktreeId: ctx.worktreeId, root: ctx.workspaceRoot, target }
    : undefined
}

export function openEditorSource(
  filePath: string,
  line: number,
  column: number,
  { worktreeId, root, target }: EditorSourceWorkspace
) {
  const relativePath = relativePathInsideRoot(root, filePath)
  if (!relativePath) {
    return
  }
  const state = useAppStore.getState()
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const executionHostId = environmentId ? toRuntimeExecutionHostId(environmentId) : 'local'
  const pathKey = normalizeRuntimePathForComparison(filePath)
  const existing = openEditorFilesOnHost(target, root, worktreeId).find(
    (file) => normalizeRuntimePathForComparison(file.filePath) === pathKey
  )
  const editorPath = existing?.filePath ?? filePath
  const id = state.openFile(
    {
      filePath: editorPath,
      relativePath: existing?.relativePath ?? relativePath,
      worktreeId,
      runtimeEnvironmentId: environmentId,
      language: detectLanguage(filePath),
      mode: 'edit'
    },
    { executionHostId, focusEditor: true, suppressActiveRuntimeFallback: environmentId === null }
  )
  const next = useAppStore.getState()
  if (
    !next.openFiles.some(
      (file) =>
        file.id === id &&
        file.worktreeId === worktreeId &&
        (file.runtimeEnvironmentId ?? null) === environmentId
    )
  ) {
    return
  }
  if (!isWorkspaceSelected(next, { worktreeId, executionHostId })) {
    next.setActiveWorktree(worktreeId, executionHostId)
  }
  scheduleEditorLineReveal(useAppStore.getState, editorPath, line, column, id)
}
