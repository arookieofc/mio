import type {
  OpenIdeaHierarchy,
  OpenIdeaHierarchyItem,
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult,
  OpenIdeaOutlineItem
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../shared/rpc-contract/editor/openidea-params'
import { openIdeaErrorDetails, type startOpenIdeaServer } from './openidea-server'

function beforeOrAt(a: OpenIdeaPosition, b: OpenIdeaPosition) {
  return a.line < b.line || (a.line === b.line && a.col <= b.col)
}

function enclosingDeclaration(
  items: OpenIdeaOutlineItem[],
  pos: OpenIdeaPosition,
  kinds: readonly string[]
): OpenIdeaOutlineItem | undefined {
  for (const item of items) {
    if (beforeOrAt(item.range.start, pos) && beforeOrAt(pos, item.range.end)) {
      const inner = enclosingDeclaration(item.children, pos, kinds)
      if (inner) {
        return inner
      }
      if (kinds.includes(item.kind)) {
        return item
      }
    }
  }
  return undefined
}

export async function queryHierarchy(
  server: ReturnType<typeof startOpenIdeaServer>,
  doc: number,
  op: Extract<
    OpenIdeaDocumentOperation,
    { kind: 'callHierarchy' | 'inspectCalls' | 'typeHierarchy' | 'inspectTypes' }
  >,
  request: number
): Promise<OpenIdeaDocumentResult> {
  const types = op.kind === 'typeHierarchy' || op.kind === 'inspectTypes'
  async function load(pos: OpenIdeaPosition): Promise<OpenIdeaDocumentResult> {
    const args = { doc, pos, direction: op.direction }
    if (types) {
      const [items, root] = await Promise.all([
        server.invoke<OpenIdeaHierarchyItem[]>('lsp_type_hierarchy', args, null),
        server.invoke<OpenIdeaHierarchyItem | null>(
          'lsp_prepare_type_hierarchy',
          { doc, pos },
          null
        )
      ])
      return { kind: 'typeHierarchy', hierarchy: { items, root, incomplete: null } }
    }
    // Each language-server request has its own engine deadline.
    const hierarchy = await server.invoke<OpenIdeaHierarchy>(
      'lsp_call_hierarchy',
      { ...args, request },
      null
    )
    return { kind: 'callHierarchy', hierarchy }
  }
  try {
    return await load(op.pos)
  } catch (error) {
    const details = openIdeaErrorDetails(error)
    if (
      (op.kind === 'callHierarchy' || op.kind === 'typeHierarchy') &&
      details?.kind === 'notFound'
    ) {
      const outline = await server.invoke<OpenIdeaOutlineItem[]>('doc_outline', { doc })
      const kinds = types
        ? ['class', 'interface', 'struct', 'enum', 'trait']
        : ['function', 'method', 'constructor']
      const at = enclosingDeclaration(outline, op.pos, kinds)?.selection_range.start
      if (at && (at.line !== op.pos.line || at.col !== op.pos.col)) {
        return load(at)
      }
    }
    if (details) {
      throw new Error(details.message)
    }
    throw error
  }
}
