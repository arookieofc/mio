import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { useAppStore } from '@/store'
import {
  resolveSourceCopy,
  type WorkspaceResource
} from '@/lib/workspace/ownership/workspace-copy-owner'
import { buildWorkspaceFileContextForFile } from '@/runtime/files/workspace-file-host-routing'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
export type OpenIdeaEditorContext = {
  filePath: string
  workspaceRoot: string | null
  worktreeId?: string
  source?: WorkspaceResource
}
export function resolveEditorHost(ctx: OpenIdeaEditorContext): RuntimeClientTarget | null {
  try {
    if (!ctx.worktreeId || !ctx.workspaceRoot) {
      if (ctx.source?.externalSshTargetId || ctx.source?.operationProvenance) {
        return null
      }
      return ctx.source?.runtimeEnvironmentId
        ? { kind: 'environment', environmentId: ctx.source.runtimeEnvironmentId }
        : { kind: 'local' }
    }
    if (ctx.source?.externalSshTargetId) {
      return null
    }
    let environmentId = ctx.source?.runtimeEnvironmentId
    if (ctx.source?.operationProvenance) {
      const copy = resolveSourceCopy(useAppStore.getState(), ctx.worktreeId, ctx.source)
      if (copy.kind !== 'resolved' || copy.owner.at !== 'local') {
        return null
      }
      environmentId =
        copy.owner.endpoint.kind === 'environment' ? copy.owner.endpoint.environmentId : null
    }
    const { target, connectionId } = buildWorkspaceFileContextForFile(
      ctx.worktreeId,
      ctx.workspaceRoot,
      ctx.filePath,
      environmentId
    )
    if (connectionId) {
      return null
    }
    return target
  } catch {
    return null
  }
}

export function openEditorFilesOnHost(
  target: RuntimeClientTarget,
  root: string | null,
  worktreeId?: string,
  includeUnstagedDiffs = false
) {
  return useAppStore.getState().openFiles.filter((file) => {
    if (
      (file.mode !== 'edit' &&
        !(includeUnstagedDiffs && file.mode === 'diff' && file.diffSource === 'unstaged')) ||
      file.isUntitled ||
      (worktreeId && file.worktreeId !== worktreeId) ||
      (root && !relativePathInsideRoot(root, file.filePath))
    ) {
      return false
    }
    const host = resolveEditorHost({
      filePath: file.filePath,
      worktreeId: file.worktreeId,
      workspaceRoot: root,
      source: file
    })
    return target.kind === 'local'
      ? host?.kind === 'local'
      : host?.kind === 'environment' && host.environmentId === target.environmentId
  })
}
