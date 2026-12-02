import { translate } from '@/i18n/i18n'
import type { Text } from '@codemirror/state'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import type { EditorCallHierarchyRequest } from '@/store/code-intelligence/code-intelligence-types'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { sendOpenIdeaDocument } from './openidea-document-rpc'

export function editorCallHierarchy(
  document: OpenIdeaEditorDocument,
  doc: Text,
  viewId: string,
  workspace: EditorSourceWorkspace,
  filePath: string,
  line: number,
  column: number
): EditorCallHierarchyRequest {
  const pos = { line: line - 1, col: column - 1 }
  return {
    viewId,
    origin: { filePath, line, column, workspace },
    async load(direction, item) {
      const route = await document.routeFor(doc)
      if (!route || route === 'legacy' || !route.semanticViewsProtocol) {
        throw new Error(
          translate('ideCalls.unavailable', 'Call hierarchy is unavailable on this workspace host.')
        )
      }
      const source = await document.editTarget(doc, pos)
      if (!source?.route.semanticViewsProtocol) {
        throw new Error(
          translate(
            'ideCalls.changed',
            'The workspace or document changed. Reopen the call hierarchy.'
          )
        )
      }
      const relativePath = item && relativePathInsideRoot(workspace.root, item.path)
      if (item && !relativePath) {
        throw new Error(translate('ideCalls.outside', 'This symbol is outside the workspace.'))
      }
      const result =
        item && relativePath
          ? await sendOpenIdeaDocument(
              { ...source.route, relativePath },
              { kind: 'inspectCalls', pos: item.selectionRange.start, direction }
            )
          : await sendOpenIdeaDocument(source.route, {
              kind: 'callHierarchy',
              handle: source.handle,
              version: source.version,
              pos,
              direction
            })
      if (
        result.kind !== 'callHierarchy' ||
        !source.isCurrent() ||
        !(await source.isOwnerCurrent())
      ) {
        throw new Error(
          translate(
            'ideCalls.changed',
            'The workspace or document changed. Reopen the call hierarchy.'
          )
        )
      }
      const { root, items, incomplete } = result.hierarchy
      const inside = items.filter((i) => !i.uri && relativePathInsideRoot(workspace.root, i.path))
      return {
        root,
        items: inside,
        isCurrent: async () => (await source.isOwnerCurrent()) && source.isCurrent(),
        incomplete: Boolean(incomplete) || inside.length < items.length
      }
    }
  }
}
