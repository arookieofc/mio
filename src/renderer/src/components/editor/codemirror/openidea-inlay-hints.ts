import { StateEffect, StateField, type Text } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import { attachTextTooltip } from '@/components/ui/dom-text-tooltip'
import type { OpenIdeaInlayHint } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { createCoalescingKeyedRunner } from '../../../../../shared/concurrency/coalescing-keyed-runner'
import { useAppStore } from '@/store'
import { sendOpenIdeaDocument } from './openidea-document-rpc'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'

class HintLabel extends WidgetType {
  private disposeTooltip: (() => void) | null = null

  constructor(private readonly hint: OpenIdeaInlayHint) {
    super()
  }

  eq(other: HintLabel) {
    const a = this.hint,
      b = other.hint
    return (
      a.label === b.label &&
      a.tooltip === b.tooltip &&
      a.paddingLeft === b.paddingLeft &&
      a.paddingRight === b.paddingRight
    )
  }

  toDOM() {
    const span = document.createElement('span')
    span.className = [
      'cm-ide-inlay rounded-sm bg-muted px-0.5 text-xs text-muted-foreground',
      this.hint.paddingLeft && 'ml-1',
      this.hint.paddingRight && 'mr-1'
    ]
      .filter(Boolean)
      .join(' ')
    span.textContent = this.hint.label.replace(/[\r\n]+/g, ' ')
    if (this.hint.tooltip) {
      this.disposeTooltip = attachTextTooltip(span, this.hint.tooltip)
    }
    return span
  }

  destroy(): void {
    this.disposeTooltip?.()
    this.disposeTooltip = null
  }
}

function decorations(doc: Text, hints: OpenIdeaInlayHint[], first: number, last: number) {
  return Decoration.set(
    hints.flatMap((hint) => {
      const { line, col } = hint.position
      if (!hint.label || !Number.isInteger(line) || line < first || line > last) {
        return []
      }
      const row = doc.line(line + 1)
      if (!Number.isInteger(col) || col < 0 || col > row.length) {
        return []
      }
      return [
        Decoration.widget({
          widget: new HintLabel(hint),
          side: hint.kind === 'parameter' ? -1 : 1
        }).range(row.from + col)
      ]
    }),
    true
  )
}

const setHints = StateEffect.define<ReturnType<typeof decorations>>()
const hintsField = StateField.define({
  create: () => Decoration.none,
  update(value, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setHints)) {
        return effect.value
      }
    }
    return transaction.docChanged ? Decoration.none : value
  },
  provide: (field) => EditorView.decorations.from(field)
})

export function openIdeaInlayHints(document: OpenIdeaEditorDocument) {
  return [
    hintsField,
    ViewPlugin.define((view) => {
      const run = createCoalescingKeyedRunner<void>()
      let generation = 0
      let timer: ReturnType<typeof setTimeout> | undefined
      let enabled = useAppStore.getState().settings?.editorInlayHints !== false
      function queueRefresh(ticket: number, retry: boolean, delay: number) {
        timer = setTimeout(() => {
          void run('view', 'viewport', () => refresh(ticket, retry)).catch(() => {})
        }, delay)
      }
      function schedule() {
        const ticket = ++generation
        clearTimeout(timer)
        if (enabled) {
          queueRefresh(ticket, true, 180)
        }
      }
      async function refresh(ticket: number, retry: boolean) {
        if (ticket !== generation || !view.inView) {
          return
        }
        const doc = view.state.doc
        const route = await document.routeFor(doc)
        if (!route || route === 'legacy' || !route.semanticViewsProtocol || ticket !== generation) {
          return
        }
        const target = await document.editTarget(doc)
        if (!target?.route.semanticViewsProtocol || ticket !== generation) {
          return
        }
        const first = doc.lineAt(view.viewport.from),
          last = doc.lineAt(view.viewport.to)
        const range = {
          start: { line: first.number - 1, col: 0 },
          end: { line: last.number - 1, col: last.length }
        }
        const result = await sendOpenIdeaDocument(target.route, {
          kind: 'inlayHints',
          handle: target.handle,
          version: target.version,
          range
        }).catch(() => null)
        if (
          ticket !== generation ||
          !(await target.isOwnerCurrent()) ||
          !target.isCurrent() ||
          ticket !== generation
        ) {
          return
        }
        const hints = result?.kind === 'inlayHints' ? result.hints : []
        view.dispatch({
          effects: setHints.of(decorations(doc, hints, first.number - 1, last.number - 1))
        })
        if (retry && !hints.length && ticket === generation) {
          queueRefresh(ticket, false, 1200)
        }
      }
      const unsubscribe = useAppStore.subscribe((state, previous) => {
        if (state.settings?.editorInlayHints !== previous.settings?.editorInlayHints) {
          enabled = state.settings?.editorInlayHints !== false
          schedule()
          if (!enabled) {
            view.dispatch({ effects: setHints.of(Decoration.none) })
          }
        }
      })
      schedule()
      return {
        update(update) {
          if (
            update.docChanged ||
            update.viewportChanged ||
            (update.focusChanged && view.hasFocus)
          ) {
            schedule()
          }
        },
        destroy() {
          generation++
          clearTimeout(timer)
          unsubscribe()
        }
      }
    })
  ]
}
