import { translate } from '@/i18n/i18n'
import type { Text } from '@codemirror/state'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import type {
  EditorHierarchyMode,
  EditorHierarchyRequest
} from '@/store/code-intelligence/code-intelligence-types'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { sendOpenIdeaDocument } from './openidea-document-rpc'

export function editorHierarchy(
  mode: EditorHierarchyMode,
  document: OpenIdeaEditorDocument,
  doc: Text,
  viewId: string,
  workspace: EditorSourceWorkspace,
  filePath: string,
  line: number,
  column: number
): EditorHierarchyRequest {
  const pos = { line: line - 1, col: column - 1 }
  const types = mode === 'type'
  const protocol = types ? 2 : 1
  const changed = () =>
    types
      ? translate(
          'ideTypes.changed',
          'The workspace or document changed. Reopen the type hierarchy.'
        )
      : translate(
          'ideCalls.changed',
          'The workspace or document changed. Reopen the call hierarchy.'
        )
  return {
    mode,
    viewId,
    origin: { filePath, line, column, workspace },
    async load(direction, item) {
      const route = await document.routeFor(doc)
      if (!route || route === 'legacy' || route.semanticViewsProtocol < protocol) {
        throw new Error(
          types
            ? translate(
                'ideTypes.unavailable',
                'Type hierarchy is unavailable on this workspace host.'
              )
            : translate(
                'ideCalls.unavailable',
                'Call hierarchy is unavailable on this workspace host.'
              )
        )
      }
      const source = await document.editTarget(doc, pos)
      if (!source || source.route.semanticViewsProtocol < protocol) {
        throw new Error(changed())
      }
      const relativePath = item && relativePathInsideRoot(workspace.root, item.path)
      if (item && !relativePath) {
        throw new Error(translate('ideCalls.outside', 'This symbol is outside the workspace.'))
      }
      const result =
        item && relativePath
          ? await sendOpenIdeaDocument(
              { ...source.route, relativePath },
              {
                kind: types ? 'inspectTypes' : 'inspectCalls',
                pos: item.selectionRange.start,
                direction
              }
            )
          : await sendOpenIdeaDocument(source.route, {
              kind: types ? 'typeHierarchy' : 'callHierarchy',
              handle: source.handle,
              version: source.version,
              pos,
              direction
            })
      if (
        !('hierarchy' in result) ||
        result.kind !== (types ? 'typeHierarchy' : 'callHierarchy') ||
        !source.isCurrent() ||
        !(await source.isOwnerCurrent())
      ) {
        throw new Error(changed())
      }
      const { root, items, incomplete } = result.hierarchy
      if (types && item && root?.name !== item.name) {
        throw new Error(changed())
      }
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
