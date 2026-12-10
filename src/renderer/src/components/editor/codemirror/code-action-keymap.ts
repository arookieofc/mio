import type { EditorView, KeyBinding } from '@codemirror/view'
import type {
  EditorQuickFixRequest,
  EditorSourceCodeEditMode
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { posToLineCol } from './code-navigation-actions'
import { captureEditorNavigation } from './openidea-navigation'

function showActionList(request: EditorQuickFixRequest | undefined): boolean {
  if (!request) {
    return false
  }
  useCodeIntelligenceStore.setState({ quickFixRequest: request })
  return true
}

function showSourceEdit(view: EditorView, mode: EditorSourceCodeEditMode): boolean {
  const show = captureEditorNavigation(view)?.showSourceCodeEdit
  show?.(mode)
  return Boolean(show)
}

export const codeActionKeymap: KeyBinding[] = [
  {
    key: 'Mod-Alt-t',
    linux: 'Alt-Shift-z',
    run: (view) => showSourceEdit(view, 'surround')
  },
  {
    key: 'Mod-Shift-Delete',
    run: (view) => showSourceEdit(view, 'unwrap')
  },
  {
    key: 'F1',
    run: (view) => {
      const show = captureEditorNavigation(view)?.showDocumentation
      if (!show) {
        return false
      }
      show(posToLineCol(view.state.doc, view.state.selection.main.head), true)
      return true
    }
  },
  {
    key: 'Mod-Shift-F12',
    run: (view) => {
      const show = captureEditorNavigation(view)?.recentLocations?.show
      show?.()
      return Boolean(show)
    }
  },
  {
    key: 'Alt-Shift-F12',
    run: (view) => {
      const navigate = captureEditorNavigation(view)?.testCounterparts
      navigate?.()
      return Boolean(navigate)
    }
  },
  {
    key: 'Mod-.',
    run: (view: EditorView) => {
      const { line, column } = posToLineCol(view.state.doc, view.state.selection.main.head)
      return showActionList(captureEditorNavigation(view)?.quickFixes?.(line, column))
    }
  },
  {
    key: 'Ctrl-F6',
    mac: 'Cmd-F6',
    run: (view) => {
      const request = captureEditorNavigation(view)?.changeSignature?.()
      if (!request) {
        return false
      }
      useCodeIntelligenceStore.setState({ changeSignatureRequest: request })
      return true
    }
  },
  {
    key: 'Ctrl-Alt-Shift-t',
    mac: 'Ctrl-t',
    run: (view: EditorView) => showActionList(captureEditorNavigation(view)?.refactor?.())
  }
]
