import type { editor as monacoEditor } from 'monaco-editor'
import { createRoot, type Root } from 'react-dom/client'
import type { DiffCommentLineTarget } from './diff-comment-line-range'
import { installDiffCommentZoneMouseDownStopper } from './diff-comment-zone-mouse-events'
import { createHostedDiffDraftSurface } from './hosted-diff-draft-surface'

export type DiffCommentSubmission = DiffCommentLineTarget & { body: string }
export type SubmitDiffComment = (args: DiffCommentSubmission) => boolean | Promise<boolean>

export type ZoneEntry = {
  zoneId: string
  domNode: HTMLElement
  // Retain the delegate because Monaco re-reads its mutated heightInPx on layoutZone.
  delegate: monacoEditor.IViewZone
  root: Root
  disposeMouseDownStopper: () => void
  lastRenderSignature: string
  // Use the first onDomNodeTop as the layout signal for scroll-to-note instead of polling.
  laidOut: boolean
}

export type DraftZoneEntry = {
  editor: monacoEditor.ICodeEditor
  zoneId: string
  domNode: HTMLElement
  marginDomNode: HTMLElement
  delegate: monacoEditor.IViewZone
  root: Root
  draft: DiffCommentLineTarget
  body: string
  createComment: SubmitDiffComment
  // A save is in flight: the body must not be carried to another card, or the note could post twice.
  submitting: boolean
  disposeMouseDownStopper: () => void
}

// Card chrome + per-line body height; used by the initial estimate and the live resize, so keep in lockstep.
export const ZONE_CHROME_PX = 68
export const ZONE_LINE_PX = 20
export const ZONE_MIN_PX = 88
const DRAFT_ZONE_DEFAULT_HEIGHT = 152

export function addDiffCommentDraftZone({
  editor,
  accessor,
  afterLineNumber,
  draft,
  body,
  createComment
}: {
  editor: monacoEditor.ICodeEditor
  accessor: monacoEditor.IViewZoneChangeAccessor
  afterLineNumber: number
  draft: DiffCommentLineTarget
  body: string
  createComment: SubmitDiffComment
}): DraftZoneEntry {
  const domNode = document.createElement('div')
  domNode.className = 'orca-diff-comment-inline'
  const hosted = createHostedDiffDraftSurface(editor, domNode)
  const cardHost = hosted?.surface ?? domNode
  const marginDomNode = document.createElement('div')
  marginDomNode.className = 'orca-diff-comment-draft-margin'
  const disposeDomMouseDownStopper = installDiffCommentZoneMouseDownStopper(domNode)
  const disposeMarginMouseDownStopper = installDiffCommentZoneMouseDownStopper(marginDomNode)
  const root = createRoot(cardHost)
  let didFocus = false
  const delegate: monacoEditor.IViewZone = {
    afterLineNumber,
    heightInPx: DRAFT_ZONE_DEFAULT_HEIGHT,
    domNode,
    marginDomNode,
    suppressMouseDown: false,
    onDomNodeTop: () => {
      hosted?.scheduleLayout()
      if (didFocus) {
        return
      }
      const textarea = cardHost.querySelector<HTMLTextAreaElement>('textarea')
      if (textarea) {
        didFocus = true
        textarea.focus()
      }
    }
  }
  const zoneId = accessor.addZone(delegate)
  return {
    editor,
    zoneId,
    domNode: cardHost,
    marginDomNode,
    delegate,
    root,
    draft,
    body,
    createComment,
    submitting: false,
    disposeMouseDownStopper: () => {
      hosted?.dispose()
      disposeDomMouseDownStopper()
      disposeMarginMouseDownStopper()
    }
  }
}

export type ResizableZoneEntry = {
  zoneId: string
  domNode: HTMLElement
  delegate: monacoEditor.IViewZone
}

// Resize through the delegate; Monaco re-reads heightInPx during layoutZone.
export function resizeDiffCommentZone(
  editor: monacoEditor.ICodeEditor,
  entry: ResizableZoneEntry
): void {
  const child = entry.domNode.firstElementChild
  const wrapperStyle = window.getComputedStyle(entry.domNode)
  const verticalPadding =
    Number.parseFloat(wrapperStyle.paddingTop) + Number.parseFloat(wrapperStyle.paddingBottom)
  // Monaco pins the zone’s old height, so scrollHeight cannot detect shrinking; measure the card plus padding.
  const childHeight = child?.getBoundingClientRect().height ?? 0
  // Detached zones cannot be measured; retain the initial estimate until the observer sees the card.
  if (childHeight <= 0) {
    return
  }
  const measured = Math.ceil(childHeight + verticalPadding)
  if (entry.delegate.heightInPx === measured) {
    return
  }
  entry.delegate.heightInPx = measured
  editor.changeViewZones((acc) => {
    acc.layoutZone(entry.zoneId)
  })
}

export type CarriedDiffCommentDraft = Pick<DraftZoneEntry, 'draft' | 'body' | 'createComment'>
export type OpenDiffCommentDraft = (
  draft: DraftZoneEntry['draft'],
  initialBody?: string,
  createComment?: DraftZoneEntry['createComment']
) => boolean

export function snapshotDiffCommentDraft(entry: DraftZoneEntry): CarriedDiffCommentDraft {
  return { draft: entry.draft, body: entry.body, createComment: entry.createComment }
}

export type RestoreDiffCommentDraft = (
  draft: DraftZoneEntry['draft'],
  body: string,
  createComment: DraftZoneEntry['createComment']
) => void
