import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { useAppStore } from '@/store'
import {
  resolveSourceCopy,
  type WorkspaceResource
} from '@/lib/workspace/ownership/workspace-copy-owner'
import { buildWorkspaceFileContextForFile } from '@/runtime/files/workspace-file-host-routing'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'

export type OpenIdeaEditorContext = {
  filePath: string
  workspaceRoot: string | null
  worktreeId?: string
  source?: WorkspaceResource
}
export type OpenIdeaRoute = {
  target: RuntimeClientTarget
  worktree: string
  relativePath: string
  documentProtocol: number
}
type Capability = { configured: boolean; documentProtocol?: number }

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

export function createEditorRouteResolver() {
  let capability: { owner: string; expires: number; ready: Promise<Capability | null> } | undefined
  return async (
    ctx: OpenIdeaEditorContext,
    length: number
  ): Promise<OpenIdeaRoute | 'legacy' | null> => {
    const target = resolveEditorHost(ctx)
    if (!target) {
      return null
    }
    const fallback = target.kind === 'local' ? 'legacy' : null
    if (!ctx.worktreeId || !ctx.workspaceRoot) {
      return fallback
    }
    const relativePath = relativePathInsideRoot(ctx.workspaceRoot, ctx.filePath)
    if (!relativePath || length > 1_000_000) {
      return fallback
    }
    const owner = JSON.stringify(target)
    if (!capability || capability.owner !== owner || capability.expires < Date.now()) {
      capability = {
        owner,
        expires: Date.now() + 60_000,
        ready: callRuntimeRpc<Capability>(
          target,
          'editor.openIdeaStatus',
          {},
          { wake: false }
        ).catch(() => null)
      }
    }
    const status = await capability.ready
    if (!status?.configured) {
      return fallback
    }

    return {
      target,
      worktree: toRuntimeWorktreeSelector(ctx.worktreeId),
      relativePath,
      documentProtocol: status.documentProtocol ?? 0
    }
  }
}
