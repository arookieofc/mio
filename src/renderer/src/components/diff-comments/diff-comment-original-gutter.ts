import type { editor as monacoEditor } from 'monaco-editor'
import { diffEditorIsSideBySide } from '../editor/diff/monaco-view/diff-editor-word-wrap-options'
import {
  installDiffCommentAddButtonOverlay,
  type DiffCommentAddButtonOverlayHandle
} from './diff-comment-add-button-overlay'
import { createInlineOriginalDiffCommentGutter } from './diff-comment-inline-original-gutter'
import {
  clampFocusLineToCommentable,
  type DiffCommentGutterTarget,
  type DiffCommentLineRange
} from './diff-comment-line-range'

type OriginalGutterArgs = {
  diffEditor: monacoEditor.IDiffEditor
  addButtonLabel: string
  commentableLineNumbers: readonly number[] | undefined
  onAddCommentClick: (
    target: DiffCommentGutterTarget,
    anchorEditor: monacoEditor.ICodeEditor
  ) => void
}

export function installOriginalDiffCommentGutter({
  diffEditor,
  addButtonLabel,
  commentableLineNumbers,
  onAddCommentClick
}: OriginalGutterArgs): DiffCommentAddButtonOverlayHandle | null {
  if (!commentableLineNumbers?.length) {
    return null
  }
  const commentableLineSet = new Set(commentableLineNumbers)
  const original = diffEditor.getOriginalEditor()
  const modified = diffEditor.getModifiedEditor()
  let active: (DiffCommentAddButtonOverlayHandle & { dom: HTMLElement }) | null = null
  let pendingRange: DiffCommentLineRange | null = null
  let disposed = false
  let queued = false

  const applyPendingRange = (): void => {
    const originalLineCount = original.getModel()?.getLineCount() ?? 0
    active?.setPendingRange(
      pendingRange && pendingRange.endLine <= originalLineCount ? pendingRange : null
    )
  }

  const refresh = (): void => {
    const split = diffEditorIsSideBySide(diffEditor)
    const editor = split ? original : modified
    const dom = editor.getDomNode()
    if (active && active.dom === dom) {
      return
    }
    active?.dispose()
    active = null
    if (!dom) {
      return
    }

    const geometry = split ? undefined : createInlineOriginalDiffCommentGutter(diffEditor, dom)
    const overlay = installDiffCommentAddButtonOverlay({
      editor,
      editorDomNode: dom,
      addButtonLabel,
      commentableLineSet,
      side: 'original',
      geometry,
      hoverLineRef: { current: null },
      onAddCommentClickRef: { current: (target) => onAddCommentClick(target, editor) }
    })
    active = {
      ...overlay,
      dom,
      dispose() {
        overlay.dispose()
        geometry?.dispose()
      }
    }
    applyPendingRange()
  }

  const scheduleRefresh = (): void => {
    if (queued || disposed) {
      return
    }
    queued = true
    queueMicrotask(() => {
      queued = false
      if (!disposed) {
        refresh()
      }
    })
  }

  const subscriptions = [
    original.onDidLayoutChange(scheduleRefresh),
    modified.onDidLayoutChange(scheduleRefresh),
    original.onDidChangeModel(scheduleRefresh),
    modified.onDidChangeModel(scheduleRefresh),
    diffEditor.onDidDispose(dispose)
  ]
  function dispose(): void {
    if (disposed) {
      return
    }
    disposed = true
    active?.dispose()
    active = null
    for (const subscription of subscriptions) {
      subscription.dispose()
    }
  }

  refresh()
  return {
    dispose,
    setPendingRange(range) {
      pendingRange =
        range &&
        range.startLine <= range.endLine &&
        commentableLineSet.has(range.startLine) &&
        clampFocusLineToCommentable(range.startLine, range.endLine, commentableLineSet) ===
          range.endLine
          ? range
          : null
      applyPendingRange()
    },
    isDragging: () => active?.isDragging() ?? false
  }
}
