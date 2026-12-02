import { queryHierarchy } from './openidea-hierarchy'
import type { OpenIdeaCompletion } from '../../../shared/rpc-contract/editor/openidea-params'
import type {
  OpenIdeaInlayHint,
  OpenIdeaDiagnostic,
  OpenIdeaHover,
  OpenIdeaLocation,
  OpenIdeaOutlineItem,
  OpenIdeaSignatureHelp,
  OpenIdeaTextEdit,
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../shared/rpc-contract/editor/openidea-document'
import { organizeDocumentImports } from './openidea-quick-fixes'
import type { startOpenIdeaServer } from './openidea-server'

type Query = Extract<
  OpenIdeaDocumentOperation,
  {
    kind:
      | 'callHierarchy'
      | 'typeHierarchy'
      | 'inlayHints'
      | 'complete'
      | 'outline'
      | 'navigate'
      | 'hover'
      | 'signature'
      | 'diagnostics'
      | 'format'
      | 'organizeImports'
  }
>
export async function queryOpenIdeaDocument(
  server: ReturnType<typeof startOpenIdeaServer>,
  doc: number,
  path: string,
  text: string,
  op: Query,
  request: number
): Promise<OpenIdeaDocumentResult> {
  switch (op.kind) {
    case 'callHierarchy':
    case 'typeHierarchy':
      return queryHierarchy(server, doc, op, request)
    case 'inlayHints': {
      const hints = await server.invoke<OpenIdeaInlayHint[]>('lsp_inlay_hints', {
        doc,
        range: op.range
      })
      return {
        kind: 'inlayHints',
        hints: hints.map(({ position, label, kind, paddingLeft, paddingRight, tooltip }) => ({
          position,
          label,
          kind,
          paddingLeft,
          paddingRight,
          tooltip
        }))
      }
    }
    case 'format':
      return {
        kind: 'textEdits',
        edits: await server.invoke<OpenIdeaTextEdit[]>('lsp_format', {
          doc,
          range: op.range,
          options: op.options
        })
      }
    case 'organizeImports':
      return {
        kind: 'textEdits',
        edits: await organizeDocumentImports(server, doc, path, op.version)
      }
    case 'complete': {
      const list = await server.invoke<{ items: OpenIdeaCompletion[] }>('lsp_completion', {
        doc,
        pos: op.pos,
        trigger: op.trigger,
        request
      })
      return { kind: 'completion', items: list.items }
    }
    case 'outline':
      return {
        kind: 'outline',
        items: await server.invoke<OpenIdeaOutlineItem[]>('doc_outline', { doc })
      }
    case 'navigate': {
      if (op.action !== 'references') {
        const items = await server.invoke<OpenIdeaLocation[]>('lsp_goto', {
          doc,
          pos: op.pos,
          kind: op.action
        })
        return { kind: 'locations', items, incomplete: false }
      }
      const result = await server.invoke<{ locations: OpenIdeaLocation[]; incomplete?: unknown }>(
        'lsp_references',
        {
          doc,
          pos: op.pos,
          request,
          includeDeclaration: true,
          projectWide: true,
          libraries: false,
          onPartial: { $channel: request }
        }
      )
      return { kind: 'locations', items: result.locations, incomplete: result.incomplete != null }
    }
    case 'hover':
      return {
        kind: 'hover',
        hover: await server.invoke<OpenIdeaHover | null>('lsp_hover', {
          doc,
          pos: op.pos,
          request
        })
      }
    case 'signature':
      return {
        kind: 'signature',
        help: await server.invoke<OpenIdeaSignatureHelp | null>('lsp_signature_help', {
          doc,
          pos: op.pos
        })
      }
    case 'diagnostics': {
      const items = await server.invoke<OpenIdeaDiagnostic[]>('lsp_snapshot_diagnostics', {
        path,
        text,
        request
      })
      return { kind: 'diagnostics', items }
    }
  }
}
