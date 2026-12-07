import { translate } from '@/i18n/i18n'
import type { FileSearchResultOwner } from '@/lib/files/search/file-search-result-owner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { openIdeaSearchScope } from './openidea-search-owner'
import type { OpenIdeaStructuralReplaceRequest } from '../../../../../../shared/rpc-contract/editor/openidea-structural'
import { toLf } from '../../../../../../shared/editor/saving/editor-end-of-line'
import {
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaReplaceRequest } from '../../../../../../shared/rpc-contract/editor/openidea-replace'
import { captureDrafts, changed } from '../../../editor/codemirror/openidea-workspace-drafts'
import { createEditPreview } from '../../../editor/codemirror/openidea-edit-preview'
import {
  sendOpenIdeaDocument as send,
  type OpenIdeaDocumentRoute
} from '../../../editor/codemirror/openidea-document-rpc'

export async function previewSearchReplace(
  owner: FileSearchResultOwner,
  request: OpenIdeaReplaceRequest | OpenIdeaStructuralReplaceRequest,
  expectedPairingRevision?: number
) {
  const structural = 'language' in request
  const anchorPath = request.files[0]?.relativePath
  const scope = openIdeaSearchScope(owner)
  if (!scope || !anchorPath) {
    throw replaceUnavailable()
  }
  const { workspace, pairingRevision, worktree, isCurrent } = scope
  const { root, target } = workspace
  if (!isCurrent() || (structural && pairingRevision !== expectedPairingRevision)) {
    throw new Error(changed)
  }
  const capability = await callRuntimeRpc<{
    configured: boolean
    workspaceReplaceProtocol?: number
    structuralSearchProtocol?: number
  }>(
    target,
    'editor.openIdeaStatus',
    {},
    { wake: false, expectedEnvironmentPairingRevision: pairingRevision }
  )
  if (
    !capability.configured ||
    !capability.workspaceReplaceProtocol ||
    (structural && !capability.structuralSearchProtocol)
  ) {
    throw replaceUnavailable()
  }
  if (!isCurrent()) {
    throw new Error(changed)
  }

  const route = {
    target,
    pairingRevision,
    worktree,
    relativePath: anchorPath
  }
  const pins: { key: string; handle: string; route: OpenIdeaDocumentRoute }[] = []
  const release = () => {
    for (const pin of pins.splice(0)) {
      void send(pin.route, { kind: 'close', handle: pin.handle }).catch(() => {})
    }
  }
  const keyFor = (path: string) => normalizeRuntimePathForComparison(resolveRuntimePath(root, path))
  const draftPaths = new Set(request.files.map((file) => keyFor(file.relativePath)))
  const drafts = captureDrafts(workspace, draftPaths)
  async function open(relativePath: string, key: string) {
    const fileRoute = { ...route, relativePath }
    const draft = drafts.get(key)
    const result = await send(
      fileRoute,
      draft ? { kind: 'open', text: toLf(draft.text) } : { kind: 'openDisk' }
    )
    if (result.kind !== 'opened') {
      throw new Error(changed)
    }
    pins.push({ route: fileRoute, key, handle: result.handle })
    return result
  }
  try {
    const anchorKey = keyFor(anchorPath)
    const { handle, version } = await open(anchorPath, anchorKey)
    for (const [key, draft] of drafts) {
      if (key !== anchorKey) {
        await open(draft.relativePath, key)
      }
    }
    const response = await send(
      route,
      structural
        ? { kind: 'previewStructuralReplace', handle, version, request }
        : { kind: 'previewReplace', handle, version, request }
    )
    if (response.kind === 'replaceNeedsTrust') {
      throw new Error(
        translate(
          'workspaceReplace.trust',
          'Trust this project in Run and Test before replacing files.'
        )
      )
    }
    if (response.kind !== 'replacePreview' || !isCurrent()) {
      throw new Error(changed)
    }
    const preview = createEditPreview(
      {
        workspace,
        handle,
        version,
        route,
        draftPaths,
        drafts,
        pins,
        target: { isCurrent, isOwnerCurrent: isCurrent },
        release
      },
      response,
      true
    )
    return { ...response, edit: preview }
  } catch (error) {
    release()
    throw error
  }
}

function replaceUnavailable() {
  return new Error(
    translate(
      'workspaceReplace.unavailable',
      'Replace in Files requires an updated IDE service on this workspace host.'
    )
  )
}
