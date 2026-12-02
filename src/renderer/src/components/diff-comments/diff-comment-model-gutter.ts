import type { editor as monacoEditor } from 'monaco-editor'
// These Monaco modules carry no localized labels and can load before the NLS pack.
import { Range } from 'monaco-editor/esm/vs/editor/common/core/range.js'
import {
  EditorOption,
  MouseTargetType
} from 'monaco-editor/esm/vs/editor/common/standalone/standaloneEnums.js'
import type { DiffCommentLineRange } from './diff-comment-line-range'

export type DiffCommentGutterGeometry = {
  getPressLine: (event: PointerEvent) => number | null
  getHoverLine: (event: monacoEditor.IEditorMouseEvent) => number | null
  getFocusLine: (anchorLine: number, editorRect: DOMRect, clientY: number) => number | null
  getLineBox: (lineNumber: number) => { top: number; bottom: number } | null
  paintRange: (range: DiffCommentLineRange | null) => void
}

export function getDiffCommentGutterLineHeight(editor: monacoEditor.ICodeEditor): number {
  const height = editor.getOption(EditorOption.lineHeight)
  return typeof height === 'number' && height > 0 ? height : 19
}

function isLineNumberTarget(
  target: monacoEditor.IMouseTarget | null
): target is monacoEditor.IMouseTargetMargin {
  return target !== null && target.type === MouseTargetType.GUTTER_LINE_NUMBERS
}

export function createModelDiffCommentGutter(
  editor: monacoEditor.ICodeEditor,
  hasLineAllowlist: boolean
): DiffCommentGutterGeometry {
  const decorations = editor.createDecorationsCollection()

  const getModelLine = (target: monacoEditor.IMouseTarget | null): number | null => {
    if (
      hasLineAllowlist &&
      (target?.type === MouseTargetType.GUTTER_VIEW_ZONE ||
        target?.type === MouseTargetType.CONTENT_VIEW_ZONE ||
        (isLineNumberTarget(target) && target.detail.isAfterLines))
    ) {
      // Monaco assigns view zones a neighboring model position, including unified deletions.
      return null
    }
    return target?.position?.lineNumber ?? null
  }

  return {
    getPressLine(event) {
      const target = editor.getTargetAtClientPoint(event.clientX, event.clientY)
      // Let Monaco handle folds and other controls in the decoration gutter.
      return isLineNumberTarget(target) ? getModelLine(target) : null
    },
    getHoverLine: (event) => getModelLine(event.target),
    getFocusLine(_anchorLine, editorRect, clientY) {
      const model = editor.getModel()
      if (!model) {
        return null
      }
      const contentProbeX = editorRect.left + editor.getLayoutInfo().contentLeft + 4
      const line = getModelLine(editor.getTargetAtClientPoint(contentProbeX, clientY))
      return line === null ? null : Math.max(1, Math.min(model.getLineCount(), line))
    },
    getLineBox(lineNumber) {
      const model = editor.getModel()
      if (!model || lineNumber < 1 || lineNumber > model.getLineCount()) {
        return null
      }
      const top = editor.getTopForLineNumber(lineNumber) - editor.getScrollTop()
      return { top, bottom: top + getDiffCommentGutterLineHeight(editor) }
    },
    paintRange(range) {
      if (!range) {
        decorations.clear()
        return
      }
      decorations.set([
        {
          range: new Range(range.startLine, 1, range.endLine, 1),
          options: {
            isWholeLine: true,
            className: 'orca-diff-comment-range-highlight',
            marginClassName: 'orca-diff-comment-range-margin'
          }
        }
      ])
    }
  }
}
