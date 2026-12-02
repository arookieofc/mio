import type { GitHubImageIntake } from '@/components/github/use-github-image-uploads'
import { useCallback, useEffect, useRef } from 'react'
import type { editor as monacoEditor } from 'monaco-editor'
import { renderDiffCommentDraftCard } from './diff-comment-zone-card'
import type { DiffCommentLineTarget } from './diff-comment-line-range'
import {
  addDiffCommentDraftZone,
  resizeDiffCommentZone,
  snapshotDiffCommentDraft,
  type CarriedDiffCommentDraft,
  type OpenDiffCommentDraft,
  type RestoreDiffCommentDraft,
  type DraftZoneEntry,
  type SubmitDiffComment
} from './diff-comment-view-zone-entry'

export type DiffCommentDraft = DiffCommentLineTarget

export type DiffCommentReviewAction = {
  onStage: SubmitDiffComment
  hasPendingReview?: boolean
}

export type UseDiffCommentDraftZoneArgs = {
  editor: monacoEditor.ICodeEditor | null
  monacoModelIdentity?: string
  getViewZoneLine?: (lineNumber: number) => number | undefined
  canOpenDraft?: boolean
  captureCreateComment?: boolean
  onCreateComment?: SubmitDiffComment
  reviewAction?: DiffCommentReviewAction
  imageUploadAddress?: GitHubImageIntake['address']
  draftPlaceholder?: string
  draftSubmitLabel?: string
  onAddCommentClick?: (args: { lineNumber: number; startLine?: number; top: number }) => void
}

export type DiffCommentDraftZoneHandle = {
  disposeDraftZone: (focusEditor?: boolean) => void
  isDraftOpen: () => boolean
  onAddCommentClickRef: React.RefObject<
    (args: { lineNumber: number; startLine?: number; top: number }) => void
  >
}

export function useDiffCommentDraftZone({
  editor,
  monacoModelIdentity,
  getViewZoneLine,
  canOpenDraft = true,
  captureCreateComment = false,
  onCreateComment,
  reviewAction,
  imageUploadAddress,
  draftPlaceholder,
  draftSubmitLabel,
  onAddCommentClick
}: UseDiffCommentDraftZoneArgs): DiffCommentDraftZoneHandle {
  const draftZoneRef = useRef<DraftZoneEntry | null>(null)
  // Retain the only draft copy between card teardown and replacement.
  const pendingDraftRef = useRef<CarriedDiffCommentDraft | null>(null)
  const previousModelIdentityRef = useRef(monacoModelIdentity)
  const reanchorFrameRef = useRef<number | null>(null)
  const onAddCommentClickRef = useRef<
    (args: { lineNumber: number; startLine?: number; top: number }) => void
  >(() => {})

  // A save settling after unmount must not restore an undisposable retry card.
  const unmountedRef = useRef(false)
  const onCreateCommentRef = useRef(onCreateComment)
  const onStage = reviewAction?.onStage
  const onStageRef = useRef(onStage)
  const canStage = onStage !== undefined
  const hasPendingReview = reviewAction?.hasPendingReview
  const onLegacyAddCommentClickRef = useRef(onAddCommentClick)

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
    }
  }, [])

  useEffect(() => {
    onCreateCommentRef.current = onCreateComment
    onStageRef.current = onStage
    onLegacyAddCommentClickRef.current = onAddCommentClick
  }, [onAddCommentClick, onCreateComment, onStage])

  const isDraftOpen = useCallback((): boolean => draftZoneRef.current !== null, [])

  const cancelReanchorFrame = useCallback((): void => {
    if (reanchorFrameRef.current === null) {
      return
    }
    cancelAnimationFrame(reanchorFrameRef.current)
    reanchorFrameRef.current = null
  }, [])

  const disposeDraftZone = useCallback((focusEditor = false): void => {
    const entry = draftZoneRef.current
    if (!entry) {
      return
    }
    draftZoneRef.current = null
    if (entry.editor.getModel()) {
      entry.editor.changeViewZones((accessor) => accessor.removeZone(entry.zoneId))
    }
    entry.disposeMouseDownStopper()
    queueMicrotask(() => entry.root.unmount())
    if (focusEditor) {
      entry.editor.focus()
    }
  }, [])

  // Re-anchor frames and settling submits need the latest opener.
  const openDraftRef = useRef<OpenDiffCommentDraft>(() => false)

  // Restore failed submissions after teardown unless another card now owns the composer; the toast covers displaced failures.
  const restoreFailedSubmit = useCallback<RestoreDiffCommentDraft>((draft, body, createComment) => {
    if (
      unmountedRef.current ||
      draftZoneRef.current ||
      openDraftRef.current(draft, body, createComment)
    ) {
      return
    }
    pendingDraftRef.current = { draft, body, createComment }
  }, [])

  const renderDraft = useCallback(
    (entry: DraftZoneEntry): void => {
      const { draft, editor } = entry
      const submit = async (body: string, handler?: SubmitDiffComment): Promise<boolean> => {
        if (!handler || entry.submitting || draftZoneRef.current !== entry) {
          return false
        }
        entry.submitting = true
        let succeeded = false
        try {
          const result = await handler({ ...draft, body })
          succeeded = result !== false
          return result
        } finally {
          entry.submitting = false
          const isActive = draftZoneRef.current === entry
          if (succeeded && isActive) {
            // Restore Monaco focus only if this card still owns it when the save settles.
            disposeDraftZone(entry.domNode.contains(document.activeElement))
          } else if (!succeeded && !isActive) {
            restoreFailedSubmit(draft, body, entry.createComment)
          }
        }
      }

      renderDiffCommentDraftCard(entry.root, draft, {
        imageUploadAddress,
        placeholder: draftPlaceholder,
        submitLabel: draftSubmitLabel,
        hasPendingReview,
        initialBody: entry.body,
        onBodyChange: (body) => {
          if (draftZoneRef.current === entry) {
            entry.body = body
          }
        },
        resizeZone: () => {
          if (draftZoneRef.current === entry) {
            resizeDiffCommentZone(editor, entry)
          }
        },
        onCancel: () => disposeDraftZone(true),
        onSubmit: (body) =>
          submit(body, captureCreateComment ? entry.createComment : onCreateCommentRef.current),
        onStage: canStage ? (body) => submit(body, onStageRef.current) : undefined
      })
    },
    [
      canStage,
      captureCreateComment,
      disposeDraftZone,
      draftPlaceholder,
      draftSubmitLabel,
      hasPendingReview,
      imageUploadAddress,
      restoreFailedSubmit
    ]
  )

  const openDraft = useCallback<OpenDiffCommentDraft>(
    (draft, initialBody = '', capturedCreateComment = onCreateCommentRef.current) => {
      if (!editor || !editor.getModel() || !capturedCreateComment || !canOpenDraft) {
        return false
      }
      const afterLineNumber = getViewZoneLine ? getViewZoneLine(draft.lineNumber) : draft.lineNumber
      if (afterLineNumber === undefined) {
        return false
      }

      disposeDraftZone()
      editor.changeViewZones((accessor) => {
        const entry = addDiffCommentDraftZone({
          editor,
          accessor,
          afterLineNumber,
          draft,
          body: initialBody,
          createComment: capturedCreateComment
        })
        draftZoneRef.current = entry
        renderDraft(entry)
      })
      // The re-anchor frame drops its draft only after a card actually mounts.
      return draftZoneRef.current !== null
    },
    [canOpenDraft, disposeDraftZone, editor, getViewZoneLine, renderDraft]
  )

  useEffect(() => {
    openDraftRef.current = openDraft
  }, [openDraft])

  // Keep the stash until mounting succeeds; the editor may still be refreshing on the first frame.
  const scheduleReanchor = useCallback((): void => {
    if (reanchorFrameRef.current !== null) {
      return
    }
    reanchorFrameRef.current = requestAnimationFrame(() => {
      reanchorFrameRef.current = null
      const pending = pendingDraftRef.current
      if (pending && openDraftRef.current(pending.draft, pending.body, pending.createComment)) {
        pendingDraftRef.current = null
      }
    })
  }, [])

  const openDraftFromArgs = useCallback(
    (args: { lineNumber: number; startLine?: number; top: number }): void => {
      if (!canOpenDraft) {
        return
      }
      if (!onCreateCommentRef.current) {
        onLegacyAddCommentClickRef.current?.(args)
        return
      }
      const current = draftZoneRef.current
      const pending = pendingDraftRef.current
      // A submitting card's text is already on its way to the store; carrying it would post it twice.
      const carriedBody =
        (current && !current.submitting ? current.body : '') || pending?.body || ''
      // A new anchor must cancel any frame that would move the card back.
      cancelReanchorFrame()
      pendingDraftRef.current = null
      if (
        !openDraft(
          { lineNumber: args.lineNumber, startLine: args.startLine },
          carriedBody,
          current?.createComment ?? pending?.createComment
        )
      ) {
        pendingDraftRef.current = pending
      }
    },
    [canOpenDraft, cancelReanchorFrame, openDraft]
  )

  useEffect(() => {
    onAddCommentClickRef.current = openDraftFromArgs
  }, [openDraftFromArgs])

  useEffect(() => {
    if (previousModelIdentityRef.current === monacoModelIdentity) {
      return
    }
    previousModelIdentityRef.current = monacoModelIdentity
    cancelReanchorFrame()
    const current = draftZoneRef.current
    if (current) {
      // In-flight saves restore their own failures; carrying their text would allow duplicate submission.
      if (!current.submitting) {
        pendingDraftRef.current = snapshotDiffCommentDraft(current)
      }
      disposeDraftZone()
    }
    if (pendingDraftRef.current) {
      scheduleReanchor()
    }
  }, [cancelReanchorFrame, disposeDraftZone, monacoModelIdentity, scheduleReanchor])

  // Combined-diff refreshes briefly clear the editor ref; retry carried drafts when its replacement arrives.
  useEffect(() => {
    if (!editor || !canOpenDraft || !pendingDraftRef.current) {
      return
    }
    scheduleReanchor()
    return cancelReanchorFrame
  }, [cancelReanchorFrame, canOpenDraft, editor, getViewZoneLine, scheduleReanchor])

  useEffect(() => {
    if (!editor) {
      return
    }
    return () => {
      cancelReanchorFrame()
      // Runs before the identity effect on a same-render swap, so stash here or the draft is lost.
      const current = draftZoneRef.current
      if (!unmountedRef.current && current && !current.submitting) {
        pendingDraftRef.current = snapshotDiffCommentDraft(current)
      }
      disposeDraftZone(false)
    }
  }, [cancelReanchorFrame, disposeDraftZone, editor])

  useEffect(() => {
    if (draftZoneRef.current) {
      renderDraft(draftZoneRef.current)
    }
  }, [renderDraft])

  return { disposeDraftZone, isDraftOpen, onAddCommentClickRef }
}
