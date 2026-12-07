import { go } from '@codemirror/lang-go'
import { python } from '@codemirror/lang-python'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { availableUnwrapPlans } from './unwrap-code-edits'

it('retains a Python branch without changing its multiline string or the next statement', () => {
  const source =
    'def run(flag):\n    if flag:\n        message = """one\n two\n"""\n        print(message)\n    else:\n        warn()\n    finish()\n'
  const state = EditorState.create({
    doc: source,
    selection: { anchor: source.indexOf('print(message)') },
    extensions: [python()]
  })
  const choice = availableUnwrapPlans(state).find(({ kind }) => kind === 'if')
  const edits = state.changes(choice ? [choice.edit] : [])
  expect(edits.apply(state.doc).toString()).toBe(
    'def run(flag):\n    message = """one\n two\n"""\n    print(message)\n    finish()\n'
  )
})

it('rejects removing the Go loop targeted by a break', () => {
  const source = 'package p\nfunc run() {\n\tfor running {\n\t\tbreak\n\t}\n}\n'
  const state = EditorState.create({
    doc: source,
    selection: { anchor: source.indexOf('break') + 1 },
    extensions: [go()]
  })
  expect(availableUnwrapPlans(state)).toEqual([])
})
