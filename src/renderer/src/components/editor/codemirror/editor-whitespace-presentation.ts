import { Compartment, type Extension } from '@codemirror/state'
import { highlightWhitespace, ViewPlugin } from '@codemirror/view'
import { useAppStore } from '@/store/index'
import type { EditorLanguagePresentationSettings } from '../../../../../shared/editor/appearance/editor-language-presentation-settings'
import { editorIndentGuides, editorWhitespaceTheme } from './editor-indent-guides'

function decorations(settings: EditorLanguagePresentationSettings | null): Extension {
  return [
    settings?.editorIndentGuides === false ? [] : editorIndentGuides,
    settings?.editorWhitespace === true ? highlightWhitespace() : []
  ]
}

export function createEditorWhitespacePresentation(): Extension {
  const compartment = new Compartment()
  const settingsObserver = ViewPlugin.define((view) => ({
    destroy: useAppStore.subscribe(({ settings }, { settings: previous }) => {
      if (
        settings?.editorIndentGuides !== previous?.editorIndentGuides ||
        settings?.editorWhitespace !== previous?.editorWhitespace
      ) {
        view.dispatch({ effects: compartment.reconfigure(decorations(settings)) })
      }
    })
  }))
  return [
    compartment.of(decorations(useAppStore.getState().settings)),
    settingsObserver,
    editorWhitespaceTheme
  ]
}
