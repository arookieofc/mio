import {
  closeCompletion,
  completionStatus,
  currentCompletions,
  selectedCompletion,
  setSelectedCompletion,
  startCompletion,
  type Completion
} from '@codemirror/autocomplete'
import type { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import type { CodeIntelBundleContext } from './codemirror-code-intel-bundle'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { caretPopupAnchor, wordAtPosition } from './openidea-text-position'
import { dispatchCodeAction } from './code-navigation-dispatch'
import type { EditorNavigationSource } from '@/store/code-intelligence/code-intelligence-types'
import { readCompletionDocumentation, readEditorHover } from './editor-documentation-source'

let nextDocumentationId = 0
const completionRestores = new WeakMap<EditorView, { state: EditorState; item: Completion }>()

export const editorDocumentationLifecycle = EditorView.updateListener.of((update) => {
  if (update.docChanged) {
    const store = useCodeIntelligenceStore.getState()
    const request = store.documentationRequest
    if (request && !request.isCurrent()) {
      store.closeDocumentation(request)
    }
  }
  const { view, state } = update
  const restore = completionRestores.get(view)
  if (!restore) {
    return
  }
  const samePosition =
    view.hasFocus && state.doc === restore.state.doc && state.selection.eq(restore.state.selection)
  const status = completionStatus(state)
  if (samePosition && status === 'pending') {
    return
  }
  completionRestores.delete(view)
  if (!samePosition || status !== 'active') {
    return
  }
  const index = currentCompletions(state).findIndex(
    (item) => item.label === restore.item.label && item.detail === restore.item.detail
  )
  if (index !== -1) {
    queueMicrotask(() => {
      if (view.state === state) {
        view.dispatch({ effects: setSelectedCompletion(index) })
      }
    })
  }
})

export function requestEditorDocumentation(
  view: EditorView,
  document: OpenIdeaEditorDocument,
  context: CodeIntelBundleContext,
  isCurrent: () => boolean,
  position: { line: number; column: number },
  navigation: EditorNavigationSource,
  preferCompletion = false
): void {
  if (!isCurrent()) {
    return
  }
  const { doc, selection } = view.state
  const line = doc.line(position.line)
  const offset = Math.min(line.to, line.from + position.column - 1)
  const completion = preferCompletion ? selectedCompletion(view.state) : null
  const word = wordAtPosition(doc, offset)
  const symbol = completion ? (completion.displayLabel ?? completion.label) : (word?.text ?? '')
  const anchor = caretPopupAnchor(view, word?.from ?? offset)
  const load = completion
    ? () => readCompletionDocumentation(completion)
    : () => readEditorHover(context, document, doc, position)
  if (completion) {
    closeCompletion(view)
  }

  useCodeIntelligenceStore.setState({
    chooser: null,
    documentationRequest: {
      id: ++nextDocumentationId,
      viewId: context.viewId,
      symbol,
      anchor,
      isCurrent,
      restoreFocus: () => {
        view.focus()
        if (completion && view.state.selection.eq(selection)) {
          completionRestores.set(view, { state: view.state, item: completion })
          if (!startCompletion(view)) {
            completionRestores.delete(view)
          }
        }
      },
      load,
      openSource:
        completion || !word
          ? undefined
          : () => dispatchCodeAction(view, context, 'definition', navigation, offset, anchor)
    }
  })
}
