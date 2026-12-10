import type {
  OpenIdeaDocumentHighlight,
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult,
  OpenIdeaOutlineItem,
  OpenIdeaSemanticTokens
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaRange } from '../../../shared/rpc-contract/editor/openidea-params'
import type { startOpenIdeaServer } from './openidea-server'
import { countIndexedOpenIdeaReferences } from './openidea-reference-counts'
import { inspectOpenIdeaDocument } from './openidea-file-diagnostics'

export type PinnedDocumentQuery =
  | Extract<
      OpenIdeaDocumentOperation,
      {
        kind:
          | 'diagnostics'
          | 'semanticTokens'
          | 'documentHighlights'
          | 'selectionRanges'
          | 'referenceCounts'
      }
    >
  | (Extract<OpenIdeaDocumentOperation, { kind: 'outline' }> & { background: true })

export function isPinnedDocumentQuery(op: OpenIdeaDocumentOperation): op is PinnedDocumentQuery {
  return (
    op.kind === 'diagnostics' ||
    op.kind === 'semanticTokens' ||
    op.kind === 'documentHighlights' ||
    op.kind === 'selectionRanges' ||
    op.kind === 'referenceCounts' ||
    (op.kind === 'outline' && op.background === true)
  )
}

export async function runPinnedDocumentQuery(
  server: ReturnType<typeof startOpenIdeaServer>,
  path: string,
  root: string,
  op: PinnedDocumentQuery,
  firstRequest: number,
  retain: () => Promise<number>
): Promise<OpenIdeaDocumentResult> {
  if (op.kind === 'diagnostics') {
    return inspectOpenIdeaDocument(server, path, op.version, retain)
  }
  // Pin the document while the language server works so edits and completion can keep using its lane.
  const doc = await retain()
  try {
    const reply: OpenIdeaDocumentResult =
      op.kind === 'referenceCounts'
        ? {
            kind: 'referenceCounts',
            counts: await countIndexedOpenIdeaReferences(
              server,
              doc,
              root,
              op.positions,
              firstRequest
            )
          }
        : await queryPinnedView(server, doc, op)
    const snapshot = await server.invoke<{ version: number; text: string }>('doc_snapshot', { doc })
    return snapshot.version === op.version
      ? reply
      : { kind: 'conflict', version: snapshot.version, text: snapshot.text }
  } finally {
    await server.invoke('doc_close', { doc }).catch(() => {})
  }
}

async function queryPinnedView(
  server: ReturnType<typeof startOpenIdeaServer>,
  doc: number,
  op: Exclude<PinnedDocumentQuery, { kind: 'diagnostics' | 'referenceCounts' }>
): Promise<OpenIdeaDocumentResult> {
  switch (op.kind) {
    case 'semanticTokens':
      return {
        kind: 'semanticTokens',
        tokens: await server.invoke<OpenIdeaSemanticTokens | null>('lsp_semantic_tokens', { doc })
      }
    case 'documentHighlights':
      return {
        kind: 'documentHighlights',
        highlights: await server.invoke<OpenIdeaDocumentHighlight[]>('lsp_document_highlights', {
          doc,
          pos: op.pos
        })
      }
    case 'outline':
      return {
        kind: 'outline',
        items: await server.invoke<OpenIdeaOutlineItem[]>('doc_outline', { doc })
      }
    case 'selectionRanges': {
      const ranges: OpenIdeaRange[] = []
      for (const offset of new Set(op.offsets)) {
        const candidates = await server.invoke<OpenIdeaRange[]>('doc_selection_ranges', {
          doc,
          offset
        })
        ranges.push(...candidates.slice(0, 128))
      }
      return { kind: 'selectionRanges', ranges }
    }
  }
}
