import type { Text } from '@codemirror/state'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import type { EditorQuickFixList } from '@/store/code-intelligence/code-intelligence-types'
import { translate as t } from '@/i18n/i18n'
import type {
  OpenIdeaPosition,
  OpenIdeaRange
} from '../../../../../shared/rpc-contract/editor/openidea-params'
import { createEditPreview } from './openidea-edit-preview'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
import { assertDraftsCurrent, changed, pinWorkspaceDrafts } from './openidea-workspace-drafts'

export async function loadEditorQuickFixes(
  document: OpenIdeaEditorDocument,
  doc: Text,
  location: OpenIdeaPosition | OpenIdeaRange,
  workspace: EditorSourceWorkspace
): Promise<EditorQuickFixList> {
  const selection = 'start' in location ? location : undefined
  const pos = 'start' in location ? location.start : location
  const route = await document.routeFor(doc)
  if (!route || route === 'legacy' || !route.quickFixProtocol) {
    throw new Error(t('ideDocument.unavailable', 'The IDE service is unavailable for this file.'))
  }
  if (selection && route.quickFixProtocol < 2) {
    throw new Error(
      t('ideDocument.host', 'Update the IDE runtime on this workspace host to use this action.')
    )
  }
  const target = await document.editTarget(doc, pos)
  if (!target) {
    throw new Error(changed)
  }
  const pins = await pinWorkspaceDrafts(target, workspace, doc)
  try {
    const diagnostics = selection
      ? undefined
      : (document.cachedDiagnostics(doc) ?? (await document.diagnostics(doc)))
    const diagnostic = diagnostics?.find(
      (d) =>
        (d.line < pos.line + 1 || (d.line === pos.line + 1 && d.column <= pos.col + 1)) &&
        (d.endLine > pos.line + 1 || (d.endLine === pos.line + 1 && d.endColumn >= pos.col + 1))
    )
    const range =
      selection ??
      (diagnostic
        ? {
            start: { line: diagnostic.line - 1, col: diagnostic.column - 1 },
            end: { line: diagnostic.endLine - 1, col: diagnostic.endColumn - 1 }
          }
        : { start: pos, end: pos })
    const { route, handle, version } = pins
    const listed = await send(route, {
      kind: 'quickFixes',
      handle,
      version,
      range,
      scope: selection ? 'refactor' : undefined
    })
    if (listed.kind !== 'quickFixes' || !target.isCurrent()) {
      throw new Error(changed)
    }
    return {
      actions: listed.actions,
      dispose: pins.release,
      async preview(action) {
        if (!target.isCurrent()) {
          throw new Error(changed)
        }
        assertDraftsCurrent(workspace, pins.drafts)
        const edit = await send(route, {
          kind: 'previewQuickFix',
          handle,
          version,
          action,
          resourcePreview: route.quickFixProtocol >= 3 ? 'directories' : true
        })
        if (edit.kind !== 'workspaceEditPreview') {
          throw new Error(changed)
        }
        return createEditPreview(pins, edit, true)
      }
    }
  } catch (error) {
    pins.release()
    throw error
  }
}
