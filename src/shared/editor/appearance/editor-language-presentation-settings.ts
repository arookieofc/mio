export type EditorLanguagePresentationSettings = {
  editorInlayHints?: boolean
  editorSemanticHighlighting?: boolean
  editorSymbolOccurrences?: boolean
  editorSymbolBreadcrumbs?: boolean
  editorStickyScroll?: boolean
  editorUsageHints?: boolean
  editorIndentGuides?: boolean
  editorWhitespace?: boolean
}

export const DEFAULT_EDITOR_LANGUAGE_PRESENTATION_SETTINGS = {
  editorIndentGuides: true,
  editorWhitespace: false,
  editorInlayHints: true,
  editorSemanticHighlighting: true,
  editorSymbolOccurrences: true,
  editorSymbolBreadcrumbs: true,
  editorStickyScroll: true,
  editorUsageHints: false
} satisfies EditorLanguagePresentationSettings
