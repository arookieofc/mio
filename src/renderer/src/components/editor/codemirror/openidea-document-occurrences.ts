import { StateEffect, StateField, type EditorState, type Text } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet } from '@codemirror/view'
import { onRuntimeEnvironmentRevisionsPublished } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store'
import { createCoalescingKeyedRunner } from '../../../../../shared/concurrency/coalescing-keyed-runner'
import type { OpenIdeaDocumentHighlight } from '../../../../../shared/rpc-contract/editor/openidea-document'
import {
  isDocumentViewPairingCurrent,
  queryOpenIdeaDocumentView,
  type DocumentViewPairing
} from './openidea-document-view-query'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { openIdeaOffset } from './openidea-text-position'

const occurrence = Decoration.mark({ class: 'cm-mio-occurrence' })
const writeOccurrence = Decoration.mark({ class: 'cm-mio-occurrence cm-mio-occurrence-write' })

function occurrenceDecorations(doc: Text, highlights: readonly OpenIdeaDocumentHighlight[]) {
  return Decoration.set(
    highlights.flatMap((highlight) => {
      if (!highlight.range) {
        return []
      }
      const from = openIdeaOffset(doc, highlight.range.start)
      const to = openIdeaOffset(doc, highlight.range.end)
      return from === null || to === null || from >= to
        ? []
        : [(highlight.kind === 'write' ? writeOccurrence : occurrence).range(from, to)]
    }),
    true
  )
}

function symbolAnchor(state: EditorState): number | undefined {
  const { main, ranges } = state.selection
  return ranges.length === 1 && main.empty ? state.wordAt(main.head)?.from : undefined
}

const setOccurrences = StateEffect.define<DecorationSet>()
const occurrenceField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setOccurrences)) {
        return effect.value
      }
    }
    return tr.docChanged || (tr.selection && symbolAnchor(tr.startState) !== symbolAnchor(tr.state))
      ? Decoration.none
      : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

export function openIdeaDocumentOccurrences(document: OpenIdeaEditorDocument) {
  return [
    occurrenceField,
    ViewPlugin.define((view) => {
      const run = createCoalescingKeyedRunner<void>()
      let generation = 0
      let disposed = false
      let enabled = useAppStore.getState().settings?.editorSymbolOccurrences !== false
      let pairing: DocumentViewPairing | undefined
      let timer: ReturnType<typeof setTimeout> | undefined
      let wasInView = view.inView

      function clear() {
        pairing = undefined
        const shown = view.state.field(occurrenceField)
        if (!shown.size) {
          return
        }
        queueMicrotask(() => {
          if (!disposed && shown === view.state.field(occurrenceField)) {
            view.dispatch({ effects: setOccurrences.of(Decoration.none) })
          }
        })
      }

      function schedule() {
        const ticket = ++generation
        clearTimeout(timer)
        const anchor = symbolAnchor(view.state)
        if (!enabled || !view.hasFocus || !view.inView || anchor === undefined) {
          clear()
          return
        }
        const doc = view.state.doc
        const current = () =>
          !disposed &&
          enabled &&
          ticket === generation &&
          view.state.doc === doc &&
          view.hasFocus &&
          view.inView
        timer = setTimeout(() => {
          void run('view', 'documentHighlights', async () => {
            const line = doc.lineAt(anchor)
            const result = await queryOpenIdeaDocumentView(
              document,
              doc,
              {
                kind: 'documentHighlights',
                pos: { line: line.number - 1, col: anchor - line.from }
              },
              current
            )
            if (
              result?.reply?.kind !== 'documentHighlights' ||
              !current() ||
              !isDocumentViewPairingCurrent(result.pairing)
            ) {
              return
            }
            pairing = result.pairing
            view.dispatch({
              effects: setOccurrences.of(occurrenceDecorations(doc, result.reply.highlights))
            })
          }).catch(() => {})
        }, 160)
      }

      const unsubscribe = useAppStore.subscribe((state) => {
        const next = state.settings?.editorSymbolOccurrences !== false
        if (enabled !== next) {
          enabled = next
          schedule()
        }
      })
      const stopWatchingPairing = onRuntimeEnvironmentRevisionsPublished(() => {
        if (!isDocumentViewPairingCurrent(pairing)) {
          schedule()
          clear()
        }
      })
      schedule()
      return {
        update(update) {
          if (
            update.docChanged ||
            update.focusChanged ||
            view.inView !== wasInView ||
            (update.selectionSet && symbolAnchor(update.startState) !== symbolAnchor(update.state))
          ) {
            schedule()
          }
          wasInView = view.inView
        },
        destroy() {
          disposed = true
          clearTimeout(timer)
          unsubscribe()
          stopWatchingPairing()
        }
      }
    }),
    EditorView.baseTheme({
      '.cm-mio-occurrence': {
        backgroundColor: 'color-mix(in srgb, var(--workflow-progress) 19%, transparent)',
        borderRadius: '2px'
      },
      '.cm-mio-occurrence-write': { boxShadow: 'inset 0 -2px var(--workflow-progress)' }
    })
  ]
}
