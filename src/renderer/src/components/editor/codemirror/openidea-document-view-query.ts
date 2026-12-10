import type { Text } from '@codemirror/state'
import {
  getRuntimeEnvironmentRegistration,
  type RuntimeEnvironmentRegistration
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { sendOpenIdeaDocument } from './openidea-document-rpc'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'

type DocumentViewQuery =
  | { kind: 'semanticTokens' }
  | { kind: 'documentHighlights'; pos: OpenIdeaPosition }
  | { kind: 'selectionRanges'; offsets: number[] }
  | { kind: 'outline'; background: true }
  | { kind: 'referenceCounts'; positions: OpenIdeaPosition[] }

const documentViewProtocol = {
  semanticTokens: 3,
  documentHighlights: 4,
  selectionRanges: 5,
  outline: 6,
  referenceCounts: 7
} satisfies Record<DocumentViewQuery['kind'], number>

export type DocumentViewPairing = {
  id: string
  registration?: RuntimeEnvironmentRegistration
}

export function isDocumentViewPairingCurrent(pairing: DocumentViewPairing | undefined) {
  return !pairing || getRuntimeEnvironmentRegistration(pairing.id) === pairing.registration
}

export async function queryOpenIdeaDocumentView(
  document: OpenIdeaEditorDocument,
  doc: Text,
  operation: DocumentViewQuery,
  current: () => boolean
) {
  if (!current()) {
    return null
  }
  const protocol = documentViewProtocol[operation.kind]
  const route = await document.routeFor(doc)
  if (!current() || !route || route === 'legacy' || route.semanticViewsProtocol < protocol) {
    return null
  }
  const target = await document.editTarget(doc)
  if (!current() || !target || target.route.semanticViewsProtocol < protocol) {
    return null
  }
  const owner =
    target.route.target.kind === 'environment' ? target.route.target.environmentId : undefined
  const pairing = owner
    ? { id: owner, registration: getRuntimeEnvironmentRegistration(owner) }
    : undefined
  const reply = await sendOpenIdeaDocument(target.route, {
    ...operation,
    handle: target.handle,
    version: target.version
  }).catch(() => null)
  if (
    !current() ||
    !(await target.isOwnerCurrent()) ||
    !current() ||
    !target.isCurrent() ||
    !isDocumentViewPairingCurrent(pairing)
  ) {
    return null
  }
  return { reply, pairing }
}
