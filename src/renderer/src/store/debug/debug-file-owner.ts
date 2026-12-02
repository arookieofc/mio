import { isWorkspaceSelected } from '@/lib/workspace/ownership/active-workspace-host'
import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
import { useAppStore } from '@/store'
import { scheduleEditorLineReveal } from '@/store/slices/editor/focus/editor-focus-reveal'
import { currentDebugConnection } from './debug-runtime-connection'
import { navigateToSourceLocation, normalizeDebugPathKey } from './debug-session-paths'

export function debugFileKey(ctx: OpenIdeaEditorContext, target = resolveEditorHost(ctx)): string {
  const path = normalizeDebugPathKey(ctx.filePath)
  if (target?.kind === 'local') {
    return path
  }
  return JSON.stringify([
    target?.environmentId ?? null,
    ctx.worktreeId ?? null,
    ctx.workspaceRoot ?? null,
    path
  ])
}

export function sessionFileKey(filePath: string): string {
  const connection = currentDebugConnection()
  return connection
    ? debugFileKey({ ...connection.context, filePath }, connection.target)
    : normalizeDebugPathKey(filePath)
}

export function isSessionFile(filePath: string, key: string): boolean {
  const connection = currentDebugConnection()
  return (
    sessionFileKey(filePath) === key &&
    (!connection ||
      Boolean(
        connection.context.workspaceRoot &&
        relativePathInsideRoot(connection.context.workspaceRoot, filePath)
      ))
  )
}

function openDebugSource(
  filePath: string,
  line: number,
  column: number,
  worktreeId: string,
  root: string,
  target: RuntimeClientTarget
) {
  const relativePath = relativePathInsideRoot(root, filePath)
  if (!relativePath) {
    return
  }
  const state = useAppStore.getState()
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const executionHostId = environmentId ? toRuntimeExecutionHostId(environmentId) : 'local'
  const id = state.openFile(
    {
      filePath,
      relativePath,
      worktreeId,
      runtimeEnvironmentId: environmentId,
      language: filePath.split('.').at(-1) ?? 'plaintext',
      mode: 'edit'
    },
    { executionHostId, focusEditor: true, suppressActiveRuntimeFallback: true }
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
  scheduleEditorLineReveal(useAppStore.getState, filePath, line, column, id)
}

export function navigateToDebugSource(
  filePath: string,
  line: number,
  column = 1,
  key?: string
): void {
  const connection = currentDebugConnection()
  if (
    connection?.context.workspaceRoot &&
    connection.context.worktreeId &&
    (!key || key === sessionFileKey(filePath))
  ) {
    openDebugSource(
      filePath,
      line,
      column,
      connection.context.worktreeId,
      connection.context.workspaceRoot,
      connection.target
    )
    return
  }
  if (key?.startsWith('[')) {
    let address: unknown
    try {
      address = JSON.parse(key)
    } catch {
      return
    }
    if (
      Array.isArray(address) &&
      address.length === 4 &&
      typeof address[0] === 'string' &&
      typeof address[1] === 'string' &&
      typeof address[2] === 'string' &&
      address[3] === normalizeDebugPathKey(filePath)
    ) {
      openDebugSource(filePath, line, column, address[1], address[2], {
        kind: 'environment',
        environmentId: address[0]
      })
    }
    return
  }
  navigateToSourceLocation(filePath, line, column)
}
