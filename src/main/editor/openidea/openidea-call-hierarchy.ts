import type {
  OpenIdeaCallHierarchy,
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult,
  OpenIdeaOutlineItem
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../shared/rpc-contract/editor/openidea-params'
import { openIdeaErrorDetails, type startOpenIdeaServer } from './openidea-server'

function beforeOrAt(a: OpenIdeaPosition, b: OpenIdeaPosition) {
  return a.line < b.line || (a.line === b.line && a.col <= b.col)
}

function enclosingCallable(
  items: OpenIdeaOutlineItem[],
  pos: OpenIdeaPosition
): OpenIdeaOutlineItem | undefined {
  for (const item of items) {
    if (beforeOrAt(item.range.start, pos) && beforeOrAt(pos, item.range.end)) {
      const inner = enclosingCallable(item.children, pos)
      if (inner) {
        return inner
      }
      if (['function', 'method', 'constructor'].includes(item.kind)) {
        return item
      }
    }
  }
  return undefined
}

export async function queryCallHierarchy(
  server: ReturnType<typeof startOpenIdeaServer>,
  doc: number,
  op: Extract<OpenIdeaDocumentOperation, { kind: 'callHierarchy' | 'inspectCalls' }>,
  request: number
): Promise<OpenIdeaDocumentResult> {
  // Preparing, querying and supplementing incoming calls each have their own engine deadline.
  const load = (pos: OpenIdeaPosition) =>
    server.invoke<OpenIdeaCallHierarchy>(
      'lsp_call_hierarchy',
      {
        doc,
        pos,
        request,
        direction: op.direction
      },
      null
    )
  try {
    return { kind: 'callHierarchy', hierarchy: await load(op.pos) }
  } catch (error) {
    const details = openIdeaErrorDetails(error)
    if (op.kind === 'callHierarchy' && details?.kind === 'notFound') {
      const outline = await server.invoke<OpenIdeaOutlineItem[]>('doc_outline', { doc })
      const at = enclosingCallable(outline, op.pos)?.selection_range.start
      if (at && (at.line !== op.pos.line || at.col !== op.pos.col)) {
        return { kind: 'callHierarchy', hierarchy: await load(at) }
      }
    }
    if (details) {
      throw new Error(details.message)
    }
    throw error
  }
}
