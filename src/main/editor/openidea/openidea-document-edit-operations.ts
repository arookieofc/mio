import type {
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaEditHistoryLeases } from './openidea-edit-history-leases'
import type { OpenIdeaDocumentSnapshot } from './openidea-document-queries'
import type { startOpenIdeaServer } from './openidea-server'
import {
  commitDocumentEdit,
  readWorkspaceEditDraft,
  type OpenIdeaWorkspaceEdit
} from './openidea-workspace-edit'

type DocumentLease = { doc: number; workspace: string; path: string; edit?: OpenIdeaWorkspaceEdit }
type TicketOperation = Extract<OpenIdeaDocumentOperation, { ticket: string }>

export async function runDocumentEditOperation(
  context: {
    server: ReturnType<typeof startOpenIdeaServer>
    queues: Map<string, Promise<void>>
    leases: ReadonlyMap<string, DocumentLease>
    history: OpenIdeaEditHistoryLeases
  },
  lease: DocumentLease,
  op: TicketOperation
): Promise<OpenIdeaDocumentResult> {
  const { server, queues, leases, history } = context
  if (op.kind === 'renameDraft' || op.kind === 'workspaceEditDraft') {
    return readWorkspaceEditDraft(lease.edit, op)
  }
  const edit = lease.edit?.ticket === op.ticket ? lease.edit : undefined
  if (!edit) {
    return { kind: 'expired' }
  }
  switch (op.kind) {
    case 'renameStatus':
      return { kind: 'renameStatus', applied: edit.applied }
    case 'workspaceEditStatus':
      return edit.status()
    case 'undoWorkspaceEdit':
    case 'redoWorkspaceEdit': {
      const direction = op.kind === 'redoWorkspaceEdit' ? 'redo' : 'undo'
      if (edit.drafts && edit.phase === (direction === 'undo' ? 'undone' : 'applied')) {
        return edit.status()
      }
      try {
        await commitDocumentEdit(
          server,
          edit,
          queues,
          leases,
          lease.workspace,
          op.drafts,
          direction
        )
      } catch (error) {
        if (edit.expired) {
          history.release(op.handle)
          return { kind: 'expired' }
        }
        throw error
      }
      return edit.status()
    }
    case 'applyRename':
    case 'applyWorkspaceEdit': {
      if (!(edit.applied && edit.drafts)) {
        if (!edit.applied) {
          const snapshot = await server.invoke<OpenIdeaDocumentSnapshot>('doc_snapshot', {
            doc: lease.doc
          })
          if (snapshot.large || snapshot.text.length > 1_000_000) {
            throw new Error('Document exceeds the IDE text limit')
          }
          if (op.version !== snapshot.version) {
            return { kind: 'conflict', version: snapshot.version, text: snapshot.text }
          }
        }
        const drafts = op.drafts ?? []
        try {
          await commitDocumentEdit(server, edit, queues, leases, lease.workspace, drafts, 'apply')
        } finally {
          if (op.retainHistory && edit.applied) {
            history.retain(op.handle, drafts, edit.retainHistory())
          }
        }
      }
      return op.kind === 'applyRename' ? { kind: 'renameApplied' } : edit.status()
    }
  }
}
