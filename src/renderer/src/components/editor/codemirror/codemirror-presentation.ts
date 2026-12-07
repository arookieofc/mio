import { Compartment, EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { highlightSelectionMatches } from '@codemirror/search'
import type { EditorTypography } from '../../../../../shared/editor/editor-typography'
import { createConflictDecorationsExtension } from './codemirror-conflict-decorations'
import { LARGE_FILE_HIGHLIGHT_LIMIT, resolveCodeMirrorLanguage } from './codemirror-languages'
import { createOpenIdeaTheme } from './codemirror-theme'

type CodeMirrorPresentation = {
  filePath: string
  language: string
  typography: EditorTypography
  autoHeight: boolean
  isDark: boolean
  readOnly: boolean
  editorWordWrap: boolean
  conflictDecorationsEnabled: boolean
  isLargeFile: boolean
}

export function createCodeMirrorPresentation() {
  const language = new Compartment()
  const theme = new Compartment()
  const editable = new Compartment()
  const wrapping = new Compartment()
  const conflict = new Compartment()
  const selectionMatches = new Compartment()

  function entries(options: CodeMirrorPresentation): [Compartment, Extension][] {
    return [
      [
        language,
        resolveCodeMirrorLanguage(
          options.language,
          options.filePath,
          options.isLargeFile ? LARGE_FILE_HIGHLIGHT_LIMIT + 1 : 0
        )
      ],
      [theme, createOpenIdeaTheme(options.typography, options.autoHeight, options.isDark)],
      [
        editable,
        [EditorState.readOnly.of(options.readOnly), EditorView.editable.of(!options.readOnly)]
      ],
      [wrapping, options.editorWordWrap ? EditorView.lineWrapping : []],
      [conflict, createConflictDecorationsExtension(options.conflictDecorationsEnabled)],
      [selectionMatches, options.isLargeFile ? [] : highlightSelectionMatches()]
    ]
  }

  return {
    extensions: (options: CodeMirrorPresentation) =>
      entries(options).map(([compartment, extension]) => compartment.of(extension)),
    reconfigure: (options: CodeMirrorPresentation) =>
      entries(options).map(([compartment, extension]) => compartment.reconfigure(extension))
  }
}
