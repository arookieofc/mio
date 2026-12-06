import { EditorState, Prec, type Extension } from '@codemirror/state'
import { autocompletion, closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldKeymap, indentOnInput } from '@codemirror/language'
import { search, searchKeymap } from '@codemirror/search'
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers
} from '@codemirror/view'
import type { OpenIdeaEditorContext } from './openidea-editor-route'
import { openIdeaInlayHints } from './openidea-inlay-hints'
import { navigationDocument } from './openidea-navigation'
import { replaceWithCompletion } from './openidea-completion'
import { OpenIdeaEditorDocument } from './openidea-editor-document'
import { createCodeLspSyncExtension } from './code-lsp-sync'
import { createCodeNavigationExtension } from './code-navigation-extension'
import {
  createCodeCompletionSource,
  createCodeIntelligenceExtension
} from './code-intelligence-extension'
import { createCodeSignatureHelpExtension } from './code-signature-extension'

export type CodeIntelBundleContext = OpenIdeaEditorContext & {
  fileId: string
  fileKey: string
  viewId: string
  language: string
  readOnly: boolean
}

export function createCodeIntelExtensionBundle(
  interactive: boolean,
  getContext: () => CodeIntelBundleContext
): Extension[] {
  const baseExtensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    history(),
    foldGutter(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    search({ top: true }),
    keymap.of([
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap,
      ...foldKeymap,
      ...closeBracketsKeymap,
      indentWithTab
    ])
  ]
  if (!interactive) {
    return [autocompletion(), ...baseExtensions]
  }
  const document = new OpenIdeaEditorDocument(getContext)
  return [
    EditorState.allowMultipleSelections.of(true),
    // Ctrl/Cmd-click is reserved for navigating to definitions.
    EditorView.clickAddsSelectionRange.of(
      (event) => event.altKey && !event.ctrlKey && !event.metaKey
    ),
    navigationDocument.of({ document, context: getContext }),
    createCodeLspSyncExtension(getContext, document),
    openIdeaInlayHints(document),
    createCodeNavigationExtension(getContext),
    createCodeIntelligenceExtension(getContext, document),
    createCodeSignatureHelpExtension(getContext, document),
    autocompletion({ override: [createCodeCompletionSource(getContext, document)] }),
    Prec.high(keymap.of([{ key: 'Tab', run: replaceWithCompletion }])),
    ...baseExtensions
  ]
}
