import type {
  OpenIdeaEditStatus,
  OpenIdeaEditTransition
} from '../../../../../shared/rpc-contract/editor/openidea-workspace-edit'
import { translate as t } from '@/i18n/i18n'
import { sendOpenIdeaDocument as send, type OpenIdeaDocumentRoute } from './openidea-document-rpc'

export function resultMatchesWorkspaceEdit(
  status: OpenIdeaEditStatus,
  transition: OpenIdeaEditTransition
) {
  return status.phase === (transition === 'undo' ? 'undone' : 'applied')
}

export async function receiveWorkspaceEditStatus(
  route: OpenIdeaDocumentRoute,
  handle: string,
  ticket: string,
  history: boolean
): Promise<OpenIdeaEditStatus | null> {
  const result = await send(route, {
    kind: history ? 'workspaceEditStatus' : 'renameStatus',
    handle,
    ticket
  })
  if (result.kind === 'workspaceEditStatus') {
    return result
  }
  if (result.kind === 'renameStatus') {
    return {
      kind: 'workspaceEditStatus',
      phase: result.applied ? 'applied' : 'preview',
      canUndo: false
    }
  }
  return null
}

export async function readEditedDraft(
  route: OpenIdeaDocumentRoute,
  handle: string,
  ticket: string,
  draft: string,
  history: boolean
): Promise<string> {
  let text = ''
  while (true) {
    const chunk = await send(route, {
      kind: history ? 'workspaceEditDraft' : 'renameDraft',
      handle,
      ticket,
      draft,
      offset: text.length
    })
    if (chunk.kind !== 'renameDraft' && chunk.kind !== 'workspaceEditDraft') {
      throw new Error(t('ideFix.historyExpired', 'The workspace edit history has expired.'))
    }
    text += chunk.text
    if (!chunk.remaining) {
      return text
    }
  }
}
