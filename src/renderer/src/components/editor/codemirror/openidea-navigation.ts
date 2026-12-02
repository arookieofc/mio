import { editorHierarchy } from './openidea-symbol-hierarchy'
import { runEditorDocumentAction } from './openidea-document-actions'
import { loadEditorQuickFixes } from './openidea-quick-fixes'
import { prepareEditorRename } from './openidea-rename'
import { Facet } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { editorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { resolveEditorHost } from '@/lib/editor/file-operations/editor-language-host'
import type { OpenIdeaOutlineItem } from '../../../../../shared/rpc-contract/editor/openidea-document'
import type {
  CodeDocumentSymbol,
  EditorNavigationSource
} from '@/store/code-intelligence/code-intelligence-types'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import type { CodeIntelBundleContext } from './codemirror-code-intel-bundle'

function toDocumentSymbol(item: OpenIdeaOutlineItem): CodeDocumentSymbol {
  return {
    name: item.name,
    detail: item.detail,
    kind: item.kind,
    line: item.range.start.line + 1,
    column: item.range.start.col + 1,
    endLine: item.range.end.line + 1,
    endColumn: item.range.end.col + 1,
    selectionLine: item.selection_range.start.line + 1,
    selectionColumn: item.selection_range.start.col + 1,
    children: item.children.map(toDocumentSymbol)
  }
}

export const navigationDocument = Facet.define<{
  document: OpenIdeaEditorDocument
  context: () => CodeIntelBundleContext
}>()
export function captureEditorNavigation(view: EditorView): EditorNavigationSource | undefined {
  const binding = view.state.facet(navigationDocument)[0]
  if (!binding) {
    return
  }
  const context = binding.context()
  const workspace = editorSourceWorkspace(context)
  const doc = view.state.doc
  return {
    workspace,
    viewId: context.viewId,
    hierarchy: workspace
      ? (mode, line, column) =>
          editorHierarchy(
            mode,
            binding.document,
            doc,
            context.viewId,
            workspace,
            context.filePath,
            line,
            column
          )
      : undefined,
    editDocument:
      workspace && !context.readOnly
        ? (action) => runEditorDocumentAction(binding.document, view, doc, action)
        : undefined,
    quickFixes:
      workspace && !context.readOnly
        ? (line, column) => ({
            viewId: context.viewId,
            load: () =>
              loadEditorQuickFixes(
                binding.document,
                doc,
                { line: line - 1, col: column - 1 },
                workspace
              )
          })
        : undefined,
    local: (workspace?.target ?? resolveEditorHost(context))?.kind === 'local',
    rename: (line, column) =>
      prepareEditorRename(binding.document, doc, { line: line - 1, col: column - 1 }, workspace),
    async outline() {
      const items = await binding.document.outline(doc)
      if (!items || items === 'legacy') {
        return items
      }
      return { source: 'openidea', symbols: items.map(toDocumentSymbol) }
    },
    async lookup(action, line, column) {
      const reply = await binding.document.locations(doc, action, {
        line: line - 1,
        col: column - 1
      })
      if (!reply || reply === 'legacy') {
        return reply
      }
      const locations = reply.items.flatMap(({ path, range, uri }) =>
        workspace && !uri && relativePathInsideRoot(workspace.root, path)
          ? [
              {
                filePath: path,
                workspace,
                line: range.start.line + 1,
                column: range.start.col + 1,
                endLine: range.end.line + 1,
                endColumn: range.end.col + 1,
                preview: null,
                symbolName: null
              }
            ]
          : []
      )
      return {
        source: 'lsp',
        serverId: null,
        locations,
        incomplete: reply.incomplete || locations.length < reply.items.length
      }
    }
  }
}
