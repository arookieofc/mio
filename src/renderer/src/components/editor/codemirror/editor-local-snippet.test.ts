import { hasNextSnippetField, nextSnippetField } from '@codemirror/autocomplete'
import { history, undo } from '@codemirror/commands'
import { EditorState, type TransactionSpec } from '@codemirror/state'
import { expect, it } from 'vitest'
import { applyLocalEditorSnippet } from './editor-local-snippet'
import { lspSnippetToCm } from './openidea-snippet'

it('preserves operand bytes and maps snippet fields across a multiline replacement in one undo step', () => {
  const receiver = 'read("""$0\n ${item}\n""")'
  const original = `    ${receiver}.for`
  let state = EditorState.create({ doc: original, extensions: [history()] })
  const view = {
    get state() {
      return state
    },
    dispatch(spec: TransactionSpec) {
      state = state.update(spec).state
    }
  }
  const marker = '__test_operand__'
  applyLocalEditorSnippet(
    view,
    lspSnippetToCm('for ${1:item} in $EXPR:\n\t${0:pass}', { EXPR: marker }),
    null,
    4,
    original.length,
    { marker, text: receiver, indent: '    ' }
  )

  expect(state.doc.toString()).toBe(`    for item in ${receiver}:\n        pass`)
  expect(state.sliceDoc(state.selection.main.from, state.selection.main.to)).toBe('item')
  expect(hasNextSnippetField(state)).toBe(true)
  expect(nextSnippetField(view)).toBe(true)
  expect(state.sliceDoc(state.selection.main.from, state.selection.main.to)).toBe('pass')
  expect(undo(view)).toBe(true)
  expect(state.doc.toString()).toBe(original)
})
