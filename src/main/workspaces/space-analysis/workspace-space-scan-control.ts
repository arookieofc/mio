import type { WorkspaceSpaceScanStatus } from '../../../shared/workspace-disk-space/workspace-space-types'
import { WorkspaceSpaceScanCapacityError } from '../../../shared/workspace-disk-space/workspace-space-scan-budget'

export class WorkspaceSpaceScanCancelledError extends Error {
  constructor() {
    super('Workspace space scan cancelled')
    this.name = 'WorkspaceSpaceScanCancelledError'
  }
}

export function throwIfWorkspaceSpaceScanAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new WorkspaceSpaceScanCancelledError()
  }
}

export function classifyWorkspaceSpaceError(error: unknown): {
  status: Exclude<WorkspaceSpaceScanStatus, 'ok'>
  message: string
} {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : ''
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof WorkspaceSpaceScanCapacityError) {
    return { status: 'unavailable', message }
  }
  if (code === 'ENOENT' || code === 'ENOTDIR') {
    return { status: 'missing', message }
  }
  if (code === 'EACCES' || code === 'EPERM') {
    return { status: 'permission-denied', message }
  }
  return { status: 'error', message }
}
