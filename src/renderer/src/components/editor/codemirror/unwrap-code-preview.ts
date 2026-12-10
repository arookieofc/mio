import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import type { UnwrapCodePlan } from './unwrap-code-edits'

const setPreview = StateEffect.define<{ owner: number; ranges: DecorationSet | null }>()
const retained = Decoration.mark({ class: 'cm-mio-unwrap-retained' })
const removed = Decoration.mark({ class: 'cm-mio-unwrap-removed' })

const previewField = StateField.define<{ owner: number; ranges: DecorationSet }>({
  create: () => ({ owner: 0, ranges: Decoration.none }),
  update(value, transaction) {
    if (transaction.docChanged) {
      return { owner: 0, ranges: Decoration.none }
    }
    for (const effect of transaction.effects) {
      if (effect.is(setPreview)) {
        const { owner, ranges } = effect.value
        if (ranges || owner === value.owner) {
          return { owner, ranges: ranges ?? Decoration.none }
        }
      }
    }
    return value
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.ranges)
})

export const unwrapCodePreview = [
  previewField,
  EditorView.theme({
    '.cm-mio-unwrap-retained': {
      backgroundColor: 'color-mix(in srgb, var(--ring) 18%, transparent)'
    },
    '.cm-mio-unwrap-removed': {
      backgroundColor: 'color-mix(in srgb, var(--destructive) 14%, transparent)',
      textDecoration: 'line-through',
      textDecorationColor: 'var(--destructive)'
    }
  })
]

export function previewUnwrapCode(
  view: EditorView,
  owner: number,
  plan: UnwrapCodePlan | null
): void {
  const current = view.state.field(previewField, false)
  if (!current || (!plan && current.owner !== owner)) {
    return
  }
  const ranges = plan
    ? Decoration.set([
        ...(plan.original.from < plan.retained.from
          ? [removed.range(plan.original.from, plan.retained.from)]
          : []),
        retained.range(plan.retained.from, plan.retained.to),
        ...(plan.retained.to < plan.original.to
          ? [removed.range(plan.retained.to, plan.original.to)]
          : [])
      ])
    : null
  view.dispatch({ effects: setPreview.of({ owner, ranges }) })
}
