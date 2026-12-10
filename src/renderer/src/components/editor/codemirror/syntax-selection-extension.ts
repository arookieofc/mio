import { Facet, Prec, Transaction, type EditorSelection } from '@codemirror/state'
import { keymap, ViewPlugin, type EditorView } from '@codemirror/view'
import { MAX_OPENIDEA_SELECTION_OFFSETS } from '../../../../../shared/rpc-contract/editor/openidea-document'
import {
  isDocumentViewPairingCurrent,
  queryOpenIdeaDocumentView,
  type DocumentViewPairing
} from './openidea-document-view-query'
import { openIdeaOffset } from './openidea-text-position'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { hasLocalSelectionTree, nextSyntaxSelection } from './syntax-selection-ranges'

const sourceDocument = Facet.define<OpenIdeaEditorDocument>()
const selectionEvent = 'select.syntax'

const selectionPlugin = ViewPlugin.define((view) => {
  const past: EditorSelection[] = []
  let pending: { steps: number } | undefined
  let cached: { ranges: { from: number; to: number }[]; pairing?: DocumentViewPairing } | undefined

  function setSelection(selection: EditorSelection) {
    view.dispatch({
      selection,
      scrollIntoView: true,
      annotations: Transaction.userEvent.of(selectionEvent)
    })
  }

  function step(local: boolean) {
    const previous = view.state.selection
    const next = nextSyntaxSelection(view.state, local, cached?.ranges ?? [])
    if (!next.eq(previous)) {
      past.push(previous)
      setSelection(next)
    }
  }

  function expand() {
    if (pending) {
      pending.steps = Math.min(64, pending.steps + 1)
      return true
    }
    const state = view.state
    const local = hasLocalSelectionTree(state)
    if (local || state.selection.ranges.length > MAX_OPENIDEA_SELECTION_OFFSETS) {
      step(local)
      return true
    }
    if (cached && isDocumentViewPairingCurrent(cached.pairing)) {
      step(false)
      return true
    }

    const request = { steps: 1 }
    pending = request
    const current = () => pending === request && view.hasFocus && view.state.doc === state.doc
    const document = state.facet(sourceDocument)[0]
    const offsets = state.selection.ranges.map(({ from }) => from)
    void queryOpenIdeaDocumentView(
      document,
      state.doc,
      { kind: 'selectionRanges', offsets },
      current
    )
      .catch(() => null)
      .then((result) => {
        if (!current()) {
          return
        }
        pending = undefined
        if (request.steps === 0) {
          return
        }
        const reply = result?.reply
        cached = {
          pairing: result?.pairing,
          ranges:
            reply?.kind === 'selectionRanges' && Array.isArray(reply.ranges)
              ? reply.ranges.flatMap((range) => {
                  const from = openIdeaOffset(state.doc, range?.start)
                  const to = openIdeaOffset(state.doc, range?.end)
                  return from === null || to === null || from >= to ? [] : [{ from, to }]
                })
              : []
        }
        for (let stepNumber = 0; stepNumber < request.steps; stepNumber++) {
          step(false)
        }
      })
    return true
  }

  function shrink() {
    if (pending?.steps) {
      pending.steps--
      return true
    }
    const previous = past.pop()
    if (previous) {
      setSelection(previous)
    }
    return true
  }

  return {
    expand,
    shrink,
    canShrink: () => past.length > 0 || Boolean(pending?.steps),
    update(update) {
      if (
        update.docChanged ||
        update.transactions.some((tr) => tr.selection && !tr.isUserEvent(selectionEvent))
      ) {
        past.length = 0
        cached = undefined
        pending = undefined
      } else if (update.focusChanged && !view.hasFocus) {
        pending = undefined
      }
    },
    destroy() {
      pending = undefined
    }
  }
})

export function syntaxSelectionActions(view: EditorView) {
  const plugin = view.plugin(selectionPlugin)
  if (!plugin) {
    return undefined
  }
  const run = (action: 'expand' | 'shrink') => {
    if (view.dom.isConnected) {
      view.focus()
      plugin[action]()
    }
  }
  return {
    expand: () => run('expand'),
    shrink: plugin.canShrink() ? () => run('shrink') : undefined
  }
}

export function syntaxSelection(document: OpenIdeaEditorDocument) {
  return [
    sourceDocument.of(document),
    selectionPlugin,
    Prec.high(
      keymap.of([
        {
          key: 'Alt-Shift-ArrowRight',
          mac: 'Alt-ArrowUp',
          run: (view) => view.plugin(selectionPlugin)?.expand() ?? false
        },
        {
          key: 'Alt-Shift-ArrowLeft',
          mac: 'Alt-ArrowDown',
          run: (view) => view.plugin(selectionPlugin)?.shrink() ?? false
        }
      ])
    )
  ]
}
