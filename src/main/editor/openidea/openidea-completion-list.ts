import type { OpenIdeaCompletion } from '../../../shared/rpc-contract/editor/openidea-params'
import type { OpenIdeaDocumentOperation } from '../../../shared/rpc-contract/editor/openidea-document'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type Candidate = OpenIdeaCompletion & { data?: unknown }

function present(item: Candidate): OpenIdeaCompletion {
  const {
    label,
    kind,
    detail,
    documentation,
    insertText,
    isSnippet,
    replaceRange,
    additionalEdits
  } = item
  return {
    label,
    kind,
    detail,
    documentation,
    insertText,
    isSnippet,
    replaceRange,
    additionalEdits
  }
}

export class OpenIdeaCompletionList {
  private constructor(
    private readonly id: number,
    private readonly version: number,
    private readonly items: Candidate[]
  ) {}

  static async open(
    server: Server,
    doc: number,
    op: Extract<OpenIdeaDocumentOperation, { kind: 'complete' }>,
    request: number
  ) {
    const { items } = await server.invoke<{ items: Candidate[] }>('lsp_completion', {
      doc,
      pos: op.pos,
      trigger: op.trigger,
      request
    })
    return new OpenIdeaCompletionList(request, op.version, items)
  }

  describe() {
    return {
      kind: 'completion' as const,
      list: this.id,
      items: this.items.map((item) => ({
        ...present(item),
        canResolve: item.data != null || !item.documentation?.value
      }))
    }
  }

  async resolve(
    server: Server,
    doc: number,
    op: Extract<OpenIdeaDocumentOperation, { kind: 'resolveCompletion' }>
  ) {
    const item = this.items[op.index]
    if (op.list !== this.id || op.version !== this.version || !item) {
      return null
    }
    const resolved = await server.invoke<Candidate>('lsp_resolve_completion', { doc, item })
    return present(resolved)
  }
}
