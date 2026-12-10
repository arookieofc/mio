import { javascript } from '@codemirror/lang-javascript'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { planSymbolDeletion } from './symbol-declaration-deletion'

it('deletes an independent declaration without removing a sibling binding or statement', () => {
  const doc =
    'export function obsolete() { return 1 }\n\nconst first = 1, second = 2;\nconst other = 4; const next = 5;\n'
  const state = EditorState.create({ doc, extensions: javascript({ typescript: true }) })
  const item = (
    name: string,
    kind: string,
    line: number,
    col: number,
    from: number,
    to: number
  ) => ({
    name,
    kind,
    detail: null,
    children: [],
    range: { start: { line, col: from }, end: { line, col: to } },
    selection_range: { start: { line, col }, end: { line, col: col + name.length } }
  })
  const obsolete = item('obsolete', 'function', 0, 16, 0, 39)
  const grouped = item('first', 'const', 2, 6, 6, 15)
  const shared = item('other', 'const', 3, 6, 6, 15)
  const plan = planSymbolDeletion(state, [obsolete, grouped, shared], 16)
  expect(
    plan && state.update({ changes: { from: plan.from, to: plan.to } }).newDoc.toString()
  ).toBe('const first = 1, second = 2;\nconst other = 4; const next = 5;\n')
  expect(planSymbolDeletion(state, [grouped], doc.indexOf('first'))).toBeNull()
  expect(planSymbolDeletion(state, [shared], doc.indexOf('other'))).toBeNull()
})
