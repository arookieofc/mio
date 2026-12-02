import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import { relativePathInsideRoot } from '../../../../shared/file-access/cross-platform-path'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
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
    openEditorSource(filePath, line, column, {
      worktreeId: connection.context.worktreeId,
      root: connection.context.workspaceRoot,
      target: connection.target
    })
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
      openEditorSource(filePath, line, column, {
        worktreeId: address[1],
        root: address[2],
        target: { kind: 'environment', environmentId: address[0] }
      })
    }
    return
  }
  navigateToSourceLocation(filePath, line, column)
}
