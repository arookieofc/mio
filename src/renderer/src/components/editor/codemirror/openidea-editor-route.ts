import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'

import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
export {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'

export type OpenIdeaRoute = {
  target: RuntimeClientTarget
  worktree: string
  relativePath: string
  documentProtocol: number
  pairingRevision?: number
  documentActionsProtocol: number
  quickFixProtocol: number
  changeSignatureProtocol?: number
  fileHistoryProtocol?: number
  renameProtocol: number
  semanticViewsProtocol: number
  navigationProtocol: number
  testNavigationProtocol?: number
}
type Capability = {
  configured: boolean
  documentProtocol?: number
  documentActionsProtocol?: number
  quickFixProtocol?: number
  changeSignatureProtocol?: number
  fileHistoryProtocol?: number
  renameProtocol?: number
  semanticViewsProtocol?: number
  navigationProtocol?: number
  testNavigationProtocol?: number
}

let serviceRevision = 0
export function refreshOpenIdeaRoutes() {
  serviceRevision++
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
    const pairingRevision =
      target.kind === 'environment'
        ? getRuntimeEnvironmentRevision(target.environmentId)
        : undefined
    const owner = JSON.stringify([target, pairingRevision, serviceRevision])
    if (!capability || capability.owner !== owner || capability.expires < Date.now()) {
      capability = {
        owner,
        expires: Date.now() + 60_000,
        ready: callRuntimeRpc<Capability>(
          target,
          'editor.openIdeaStatus',
          {},
          { wake: false, expectedEnvironmentPairingRevision: pairingRevision }
        ).catch(() => null)
      }
    }
    const status = await capability.ready
    if (!status?.configured) {
      return fallback
    }

    return {
      target,
      pairingRevision,
      worktree: toRuntimeWorktreeSelector(ctx.worktreeId),
      relativePath,
      documentProtocol: status.documentProtocol ?? 0,
      documentActionsProtocol: status.documentActionsProtocol ?? 0,
      quickFixProtocol: status.quickFixProtocol ?? 0,
      changeSignatureProtocol: status.changeSignatureProtocol ?? 0,
      fileHistoryProtocol: status.fileHistoryProtocol ?? 0,
      renameProtocol: status.renameProtocol ?? 0,
      semanticViewsProtocol: status.semanticViewsProtocol ?? 0,
      navigationProtocol: status.navigationProtocol ?? 0,
      testNavigationProtocol: status.testNavigationProtocol ?? 0
    }
  }
}
