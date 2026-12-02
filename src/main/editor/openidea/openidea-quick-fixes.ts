import { isAbsolute, relative } from 'node:path'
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
  kind: string | null
  command: { command: string } | null
}

async function resolveAction(server: Server, doc: number, action: Action) {
  const resolved = action.edit
    ? action
    : await server.invoke<Action>('lsp_resolve_code_action', { doc, action })
  if (resolved.disabledReason) {
    throw new Error(resolved.disabledReason)
  }
  return resolved
}

export async function organizeDocumentImports(
  server: Server,
  doc: number,
  path: string,
  version: number
) {
  const kind = 'source.organizeImports'
  const start = { line: 0, col: 0 }
  const actions = await server.invoke<Action[]>('lsp_code_actions', {
    doc,
    range: { start, end: start },
    only: [kind]
  })
  const matching = actions.filter((a) => a.kind === kind || a.kind?.startsWith(`${kind}.`))
  const enabled = matching.filter((a) => !a.disabledReason)
  const action = enabled.find((a) => a.isPreferred) ?? enabled[0]
  if (!action) {
    throw new Error(
      matching[0]?.disabledReason ??
        'The language provider offered no import action for this document.'
    )
  }
  const resolved = await resolveAction(server, doc, action)
  // vtsls attaches a telemetry notification to its complete text edit.
  if (resolved.command && resolved.command.command !== '_typescript.didOrganizeImports') {
    throw new Error('This import organizer requires a separate language-server command.')
  }
  return (resolved.edit?.files ?? []).flatMap((file) => {
    if (
      file.kind !== 'edit' ||
      !isAbsolute(file.path) ||
      relative(path, file.path) !== '' ||
      (file.version != null && file.version !== version)
    ) {
      throw new Error('The import organizer returned edits outside the current document version.')
    }
    return file.edits
  })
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
    const resolved = await resolveAction(server, doc, action)
    if (!resolved.edit?.files.length) {
      throw new Error('This action has no previewable text edits.')
    }
    return {
      edit: await OpenIdeaWorkspaceEdit.prepare(root, resolved.edit),
      hasCommand: Boolean(resolved.command)
    }
  }
}
