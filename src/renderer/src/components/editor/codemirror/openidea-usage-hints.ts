import { StateEffect } from '@codemirror/state'
import { Decoration, ViewPlugin, WidgetType, type EditorView } from '@codemirror/view'
import { attachTextTooltip } from '@/components/ui/dom-text-tooltip'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { createCoalescingKeyedRunner } from '../../../../../shared/concurrency/coalescing-keyed-runner'
import { MAX_OPENIDEA_REFERENCE_COUNTS } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { triggerCodeAction, type CodeNavigationContext } from './code-navigation-actions'
import type { EditorOutlineSymbol } from './editor-outline-symbols'
import { editorOutline } from './openidea-editor-outline'
import {
  isDocumentViewPairingCurrent,
  queryOpenIdeaDocumentView
} from './openidea-document-view-query'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'

const USAGE_KINDS = new Set([
  'class',
  'interface',
  'struct',
  'enum',
  'trait',
  'function',
  'method',
  'constructor',
  'typeAlias',
  'macro'
])
const repaint = StateEffect.define<null>()
const MAX_VISIBLE_HINTS = 24
const COUNT_STALE_MS = 30_000

function usageTargets(roots: readonly EditorOutlineSymbol[], targets: EditorOutlineSymbol[] = []) {
  for (const symbol of roots) {
    if (USAGE_KINDS.has(symbol.kind) && !/^<.*>$| callback$/u.test(symbol.name)) {
      targets.push(symbol)
    }
    usageTargets(symbol.children, targets)
  }
  return targets
}

class UsageHint extends WidgetType {
  private disposeTooltip: (() => void) | undefined

  constructor(
    private readonly target: EditorOutlineSymbol,
    private readonly label: string,
    private readonly tooltip: string,
    private readonly find: (anchor: { x: number; y: number }) => void
  ) {
    super()
  }

  eq(other: UsageHint) {
    return (
      this.target === other.target && this.label === other.label && this.tooltip === other.tooltip
    )
  }

  toDOM() {
    const button = document.createElement('button')
    button.type = 'button'
    button.className =
      'cm-mio-usage-hint ml-3 rounded-sm px-1 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-1 focus-visible:outline-ring'
    button.textContent = this.label
    button.setAttribute('aria-label', this.tooltip)
    this.disposeTooltip = attachTextTooltip(button, this.tooltip)
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      const rect = button.getBoundingClientRect()
      this.find({ x: rect.left, y: rect.bottom + 4 })
    })
    return button
  }

  destroy() {
    this.disposeTooltip?.()
  }
}

function usageLabel(count: number | null | undefined) {
  if (count === 1) {
    return translate('ideUsageHints.one', '1 indexed usage')
  }
  return count
    ? translate('ideUsageHints.many', '{{total}} indexed usages', { total: count })
    : translate('ideUsageHints.find', 'Find usages')
}

function visibleUsageTargets(view: EditorView, targets: readonly EditorOutlineSymbol[]) {
  const seen = new Set<number>()
  const visible: EditorOutlineSymbol[] = []
  for (const target of targets) {
    if (
      !view.visibleRanges.some(
        (range) => range.from <= target.declaration && target.declaration <= range.to
      )
    ) {
      continue
    }
    const line = view.state.doc.lineAt(target.declaration).number
    if (!seen.has(line)) {
      visible.push(target)
      seen.add(line)
      if (visible.length >= MAX_VISIBLE_HINTS) {
        break
      }
    }
  }
  return visible
}

export function openIdeaUsageHints(
  document: OpenIdeaEditorDocument,
  context: () => CodeNavigationContext
) {
  return ViewPlugin.define(
    (view) => {
      const run = createCoalescingKeyedRunner<void>()
      const counts = new Map<EditorOutlineSymbol, { value: number | null; measuredAt: number }>()
      let outline = view.state.field(editorOutline)
      let targets = usageTargets(outline?.roots ?? []).sort((a, b) => a.declaration - b.declaration)
      let decorations = Decoration.none
      let settings = useAppStore.getState().settings
      let generation = 0
      let timer: ReturnType<typeof setTimeout> | undefined
      let disposed = false

      function enabled() {
        return settings?.editorUsageHints === true && view.inView
      }

      function render() {
        clearTimeout(timer)
        const snapshot = outline
        if (!enabled() || !snapshot || !isDocumentViewPairingCurrent(snapshot.pairing)) {
          decorations = Decoration.none
          return
        }
        const ticket = generation
        const doc = view.state.doc
        const sameOutline = () =>
          !disposed &&
          enabled() &&
          view.state.doc === doc &&
          view.state.field(editorOutline, false) === snapshot &&
          isDocumentViewPairingCurrent(snapshot.pairing)
        const current = () => ticket === generation && sameOutline()
        const visible = visibleUsageTargets(view, targets)
        decorations = Decoration.set(
          visible.map((target) =>
            Decoration.widget({
              side: 1,
              widget: new UsageHint(
                target,
                usageLabel(counts.get(target)?.value),
                translate('ideUsageHints.show', 'Find usages of {{name}}', { name: target.name }),
                (anchor) => {
                  if (sameOutline()) {
                    triggerCodeAction(view, context(), 'references', target.declaration, anchor)
                  }
                }
              )
            }).range(doc.lineAt(target.declaration).to)
          ),
          true
        )
        const pending = visible
          .filter((target) => !counts.has(target))
          .slice(0, MAX_OPENIDEA_REFERENCE_COUNTS)
        if (!pending.length) {
          return
        }
        timer = setTimeout(() => {
          void run('view', 'visible-references', async () => {
            const batch = pending.filter((target) => !counts.has(target))
            if (!batch.length || !current()) {
              return
            }
            const positions = batch.map(({ declaration }) => {
              const line = doc.lineAt(declaration)
              return { line: line.number - 1, col: declaration - line.from }
            })
            const result = await queryOpenIdeaDocumentView(
              document,
              doc,
              { kind: 'referenceCounts', positions },
              current
            ).catch(() => null)
            if (!current() || !isDocumentViewPairingCurrent(result?.pairing)) {
              return
            }
            const reply = result?.reply
            const values =
              reply?.kind === 'referenceCounts' && Array.isArray(reply.counts) ? reply.counts : []
            const measuredAt = Date.now()
            if (values.every((value) => value === null)) {
              for (const target of visible) {
                if (!counts.has(target)) {
                  counts.set(target, { value: null, measuredAt })
                }
              }
            } else {
              batch.forEach((target, index) => {
                counts.set(target, { value: values[index] ?? null, measuredAt })
              })
            }
            view.dispatch({ effects: repaint.of(null) })
          }).catch(() => {})
        }, 250)
      }

      const unsubscribe = useAppStore.subscribe((state) => {
        const toggled = state.settings?.editorUsageHints !== settings?.editorUsageHints
        const translated = state.settings?.uiLanguage !== settings?.uiLanguage
        settings = state.settings
        if (toggled) {
          generation++
          counts.clear()
        }
        if (toggled || translated) {
          queueMicrotask(() => {
            if (!disposed) {
              view.dispatch({ effects: repaint.of(null) })
            }
          })
        }
      })
      render()
      return {
        get decorations() {
          return decorations
        },
        update(update) {
          const snapshot = update.state.field(editorOutline)
          const changed = snapshot !== outline
          if (changed) {
            outline = snapshot
            generation++
            counts.clear()
            targets = usageTargets(snapshot?.roots ?? []).sort(
              (a, b) => a.declaration - b.declaration
            )
          } else if (update.viewportChanged || (update.focusChanged && view.hasFocus)) {
            const now = Date.now()
            for (const [target, count] of counts) {
              if (now - count.measuredAt > COUNT_STALE_MS) {
                counts.delete(target)
              }
            }
          }
          if (
            changed ||
            update.viewportChanged ||
            update.focusChanged ||
            update.transactions.some((tr) => tr.effects.some((effect) => effect.is(repaint)))
          ) {
            render()
          }
        },
        destroy() {
          disposed = true
          clearTimeout(timer)
          unsubscribe()
        }
      }
    },
    { decorations: (value) => value.decorations }
  )
}
