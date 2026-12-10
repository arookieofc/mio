import type { Text } from '@codemirror/state'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import type { EditorChangeSignatureTarget } from '@/store/code-intelligence/code-intelligence-types'
import { translate as t } from '@/i18n/i18n'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { createEditPreview } from './openidea-edit-preview'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
import { assertDraftsCurrent, changed, pinWorkspaceDrafts } from './openidea-workspace-drafts'

export async function loadChangeSignature(
  document: OpenIdeaEditorDocument,
  doc: Text,
  pos: OpenIdeaPosition,
  workspace: EditorSourceWorkspace
): Promise<EditorChangeSignatureTarget> {
  const route = await document.routeFor(doc)
  if (!route || route === 'legacy') {
    throw new Error(t('ideDocument.unavailable', 'The IDE service is unavailable for this file.'))
  }
  if (!route.changeSignatureProtocol) {
    throw new Error(
      t('ideDocument.host', 'Update the IDE runtime on this workspace host to use this action.')
    )
  }
  const target = await document.editTarget(doc)
  if (!target) {
    throw new Error(changed)
  }
  const pins = await pinWorkspaceDrafts(target, workspace, doc)
  const { route: pinnedRoute, handle, version } = pins
  const assertCurrent = async () => {
    if (!(await target.isOwnerCurrent()) || !target.isCurrent()) {
      throw new Error(changed)
    }
    assertDraftsCurrent(workspace, pins.drafts)
  }
  try {
    const reply = await send(pinnedRoute, { kind: 'prepareChangeSignature', handle, version, pos })
    await assertCurrent()
    if (reply.kind !== 'changeSignatureForm') {
      throw new Error(changed)
    }
    return {
      signature: reply.signature,
      dispose: pins.release,
      async preview(signature, acceptWarnings) {
        await assertCurrent()
        const result = await send(pinnedRoute, {
          kind: 'previewChangeSignature',
          handle,
          version,
          signature,
          acceptWarnings
        })
        await assertCurrent()
        if (result.kind === 'changeSignatureWarnings') {
          return { kind: 'warnings', messages: result.messages }
        }
        if (result.kind !== 'workspaceEditPreview') {
          throw new Error(changed)
        }
        return { kind: 'preview', edit: createEditPreview(pins, result, true) }
      }
    }
  } catch (error) {
    pins.release()
    throw error
  }
}
