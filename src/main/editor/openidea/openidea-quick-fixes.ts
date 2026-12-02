import { randomUUID } from 'node:crypto'
import type { OpenIdeaRange } from '../../../shared/rpc-contract/editor/openidea-params'
import type { OpenIdeaQuickFix } from '../../../shared/rpc-contract/editor/openidea-document'
import type { startOpenIdeaServer } from './openidea-server'
import { OpenIdeaWorkspaceEdit, type WorkspaceEdit } from './openidea-workspace-edit'

type Server = ReturnType<typeof startOpenIdeaServer>
type Action = {
  title: string
  isPreferred: boolean
  disabledReason: string | null
  edit: WorkspaceEdit | null
  command: unknown
}

export class OpenIdeaQuickFixes {
  private readonly actions = new Map<string, Action>()

  constructor(private readonly version: number) {}

  async list(server: Server, doc: number, range: OpenIdeaRange): Promise<OpenIdeaQuickFix[]> {
    const actions = await server.invoke<Action[]>('lsp_code_actions', {
      doc,
      range,
      only: ['quickfix']
    })
    return actions
      .toSorted((a, b) => Number(b.isPreferred) - Number(a.isPreferred))
      .map((action) => {
        const id = randomUUID()
        this.actions.set(id, action)
        return {
          id,
          title: action.title,
          disabled: action.disabledReason
        }
      })
  }

  async preview(server: Server, root: string, doc: number, version: number, id: string) {
    const action = this.actions.get(id)
    if (!action || this.version !== version) {
      throw new Error('The list of fixes changed. Request the fixes again.')
    }
    const resolved = action.edit
      ? action
      : await server.invoke<Action>('lsp_resolve_code_action', { doc, action })
    if (resolved.disabledReason) {
      throw new Error(resolved.disabledReason)
    }
    if (!resolved.edit?.files.length) {
      throw new Error('This action has no previewable text edits.')
    }
    return {
      edit: await OpenIdeaWorkspaceEdit.prepare(root, resolved.edit),
      hasCommand: Boolean(resolved.command)
    }
  }
}
