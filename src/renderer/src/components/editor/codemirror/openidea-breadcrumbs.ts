import { ViewPlugin } from '@codemirror/view'
import { useAppStore } from '@/store'
import type { EditorBreadcrumbChannel, EditorBreadcrumbSnapshot } from './editor-breadcrumb-channel'
import { caretTrail } from './editor-outline-symbols'
import { editorOutline } from './openidea-editor-outline'
import { isDocumentViewPairingCurrent } from './openidea-document-view-query'
import { revealCodePosition } from './reveal-code-position'

const refreshing: EditorBreadcrumbSnapshot = { roots: [], trail: [] }

export function openIdeaBreadcrumbs(channel: EditorBreadcrumbChannel) {
  return ViewPlugin.define((view) => {
    let enabled = useAppStore.getState().settings?.editorSymbolBreadcrumbs !== false

    function publishTrail() {
      if (!enabled || !view.inView) {
        channel.publish(null)
        return
      }
      const outline = view.state.field(editorOutline)
      if (!outline?.roots.length) {
        channel.publish(!outline && channel.getSnapshot() ? refreshing : null)
        return
      }
      channel.publish({
        roots: outline.roots,
        trail: caretTrail(outline.roots, view.state.selection.main.head),
        jump(declaration) {
          if (
            !enabled ||
            !view.inView ||
            view.state.field(editorOutline, false) !== outline ||
            !isDocumentViewPairingCurrent(outline.pairing)
          ) {
            return false
          }
          revealCodePosition(view, declaration)
          return true
        }
      })
    }

    const unsubscribe = useAppStore.subscribe((state) => {
      const next = state.settings?.editorSymbolBreadcrumbs !== false
      if (next !== enabled) {
        enabled = next
        publishTrail()
      }
    })
    publishTrail()
    return {
      update(update) {
        if (
          update.selectionSet ||
          update.docChanged ||
          update.geometryChanged ||
          update.startState.field(editorOutline) !== update.state.field(editorOutline)
        ) {
          publishTrail()
        }
      },
      destroy() {
        unsubscribe()
        channel.publish(null)
      }
    }
  })
}
