import { javascript } from '@codemirror/lang-javascript'
import { codeFolding, ensureSyntaxTree, foldEffect } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { joinEditorLines } from './editor-line-commands'

it('joins comments and blank lines without swallowing code or folded text', () => {
  const doc = '// first\n// second\n  \nlet n = (\n  5\n);\nlet m = 1\n \n+ 2\n'
  const initial = EditorState.create({
    doc,
    extensions: [javascript(), codeFolding()]
  })
  expect(ensureSyntaxTree(initial, doc.length, 1000)).not.toBeNull()
  const state = initial.update({
    effects: foldEffect.of({ from: initial.doc.line(4).to, to: initial.doc.line(6).to }),
    selection: EditorSelection.range(0, doc.length)
  }).state
  let result = state
  expect(
    joinEditorLines({
      state,
      dispatch: (tr) => {
        result = tr.state
      }
    })
  ).toBe(true)
  expect(result.doc.toString()).toBe('// first second\nlet n = (\n  5\n); let m = 1 + 2\n')
})
