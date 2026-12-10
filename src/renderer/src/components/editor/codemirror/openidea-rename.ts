import type { Text } from '@codemirror/state'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import type { EditorRenameTarget } from '@/store/code-intelligence/code-intelligence-types'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
import { pinWorkspaceDrafts, changed } from './openidea-workspace-drafts'
import { createEditPreview } from './openidea-edit-preview'
export async function prepareEditorRename(
  document: OpenIdeaEditorDocument,
  doc: Text,
  pos: OpenIdeaPosition,
  workspace?: EditorSourceWorkspace
): Promise<EditorRenameTarget | null | 'legacy'> {
  const route = await document.routeFor(doc)
  if (route === 'legacy' || (route && !route.renameProtocol && route.target.kind === 'local')) {
    return 'legacy'
  }
  if (!route?.renameProtocol) {
    throw new Error('Rename is unavailable on this execution host')
  }
  const target = await document.editTarget(doc, pos)
  if (!target) {
    return null
  }
  const reply = await send(target.route, {
    kind: 'prepareRename',
    handle: target.handle,
    version: target.version,
    pos
  })
  if (reply.kind !== 'renameRange' || !reply.range || !target.isCurrent()) {
    return null
  }
  if (!workspace) {
    throw new Error('Rename needs a workspace on the execution host')
  }
  const { start, end } = reply.range
  const name = doc.sliceString(
    doc.line(start.line + 1).from + start.col,
    doc.line(end.line + 1).from + end.col
  )
  return {
    name,
    preview: async (newName) => {
      const pins = await pinWorkspaceDrafts(target, workspace, doc)
      try {
        const preview = await send(pins.route, {
          kind: 'previewRename',
          handle: pins.handle,
          version: pins.version,
          pos,
          newName,
          resourcePreview:
            route.quickFixProtocol >= 3 ? 'directories' : route.quickFixProtocol ? true : undefined
        })
        if (preview.kind !== 'renamePreview') {
          throw new Error(changed)
        }
        return createEditPreview(pins, preview, Boolean(route.quickFixProtocol))
      } catch (error) {
        pins.release()
        throw error
      }
    }
  }
}
