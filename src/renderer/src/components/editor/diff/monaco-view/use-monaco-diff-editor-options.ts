import { useMemo } from 'react'
import type { editor } from 'monaco-editor'
import { monacoTypographyOptions } from '@/lib/editor/appearance/editor-typography'
import { PLUGIN_SYNTAX_EDITOR_OPTIONS } from '@/lib/monaco-languages/plugin-syntax-editor-options'
import { monacoFindOptions } from '../../monaco/monaco-find-options'
import { buildEditorUnicodeHighlightOptions } from '../../monaco/editor-unicode-highlight-options'
import type { EditorTypography } from '../../../../../../shared/editor/editor-typography'
import { buildDiffEditorHideUnchangedOptions } from './diff-editor-hide-unchanged-options'
import { diffEditorScrollbarOptions } from './diff-editor-scrollbar-options'
import { buildDiffEditorWhitespaceOptions } from './diff-editor-whitespace-options'
import { buildDiffEditorWordWrapOptions } from './diff-editor-word-wrap-options'

export function useMonacoDiffEditorOptions({
  language,
  editable,
  sideBySide,
  typography,
  wordWrap,
  showWhitespace,
  collapseUnchanged
}: {
  language: string
  editable?: boolean
  sideBySide: boolean
  typography: EditorTypography
  wordWrap?: boolean
  showWhitespace?: boolean
  collapseUnchanged?: boolean
}): editor.IDiffEditorConstructionOptions {
  // @monaco-editor/react calls updateOptions whenever this object's identity changes.
  return useMemo(
    () => ({
      dropIntoEditor: { enabled: false },
      readOnly: !editable,
      originalEditable: false,
      renderSideBySide: sideBySide,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      ...PLUGIN_SYNTAX_EDITOR_OPTIONS,
      ...monacoTypographyOptions(typography),
      lineNumbers: 'on',
      ...buildDiffEditorWordWrapOptions(wordWrap),
      ...buildDiffEditorWhitespaceOptions(showWhitespace),
      ...buildDiffEditorHideUnchangedOptions(collapseUnchanged),
      automaticLayout: true,
      renderOverviewRuler: true,
      scrollbar: diffEditorScrollbarOptions,
      padding: { top: 0 },
      find: monacoFindOptions,
      unicodeHighlight: buildEditorUnicodeHighlightOptions(language)
    }),
    [language, editable, sideBySide, typography, wordWrap, showWhitespace, collapseUnchanged]
  )
}
