import type {
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../../../shared/rpc-contract/editor/openidea-document'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { OpenIdeaRoute } from './openidea-editor-route'

export function sendOpenIdeaDocument(
  route: Pick<OpenIdeaRoute, 'target' | 'worktree' | 'relativePath' | 'pairingRevision'>,
  operation: OpenIdeaDocumentOperation
) {
  return callRuntimeRpc<OpenIdeaDocumentResult>(
    route.target,
    'editor.document',
    {
      worktree: route.worktree,
      relativePath: route.relativePath,
      operation
    },
    {
      wake: false,
      expectedEnvironmentPairingRevision: route.pairingRevision,
      timeoutMs:
        operation.kind === 'callHierarchy' ||
        operation.kind === 'inspectCalls' ||
        operation.kind === 'typeHierarchy' ||
        operation.kind === 'inspectTypes'
          ? 120_000
          : undefined
    }
  )
}
