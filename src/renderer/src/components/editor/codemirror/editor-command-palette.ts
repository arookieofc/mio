import { translate } from '@/i18n/i18n'
import type { EditorView } from '@codemirror/view'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { captureEditorNavigation } from './openidea-navigation'
import { editorCommandEntries } from './editor-command-catalog'
import type { CodeNavigationContext } from './code-navigation-actions'

export function openEditorCommandPalette(
  view: EditorView,
  getContext: () => CodeNavigationContext
): boolean {
  const navigation = captureEditorNavigation(view)
  if (!navigation || view.composing) {
    return false
  }
  const context = getContext()
  const { doc, selection } = view.state
  const isOwner = navigation.isOwner ?? (() => view.dom.isConnected)

  useCodeIntelligenceStore.setState({
    editorCommandRequest: {
      viewId: navigation.viewId,
      entries: editorCommandEntries(view, context, navigation),
      restoreFocus: () => {
        if (isOwner()) {
          view.focus()
        }
      },
      apply: (entry) => {
        if (!isOwner() || (entry.edit && (view.state.readOnly || getContext().readOnly))) {
          return
        }
        if (view.state.doc !== doc || !view.state.selection.eq(selection)) {
          useCodeIntelligenceStore.getState().showStatusHint({
            viewId: navigation.viewId,
            text: translate('ideCommands.stale', 'The editor changed. Open Editor Commands again.'),
            tone: 'info'
          })
          return
        }
        entry.run()
      }
    }
  })
  return true
}
