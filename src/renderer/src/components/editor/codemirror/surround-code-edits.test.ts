import { go } from '@codemirror/lang-go'
import { python } from '@codemirror/lang-python'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { availableSurroundPlans } from './surround-code-edits'

describe('surrounding Python statements', () => {
  it('preserves every line of a multiline string when moving its statement into a block', () => {
    const source = 'def run():\n    message = """one\n two\n"""\n    print(message)\n'
    const state = EditorState.create({
      doc: source,
      extensions: [python()],
      selection: { anchor: source.indexOf('message'), head: source.length - 1 }
    })

    const plan = availableSurroundPlans(state).find(({ action }) => action === 'if')
    const changes = state.changes(plan?.edits ?? [])
    expect(changes.apply(state.doc).toString()).toBe(
      'def run():\n    if condition:\n        message = """one\n two\n"""\n        print(message)\n'
    )
  })
})

it('accepts a complete Go expression statement after an implicit semicolon', () => {
  const source = 'package p\nfunc run() {\n\tcondition := true\n\twork()\n}\n'
  const anchor = source.indexOf('work()')
  const state = EditorState.create({
    doc: source,
    extensions: [go()],
    selection: { anchor, head: anchor + 'work()'.length }
  })

  const plan = availableSurroundPlans(state).find(({ action }) => action === 'if')
  const changes = state.changes(plan?.edits ?? [])
  expect(changes.apply(state.doc).toString()).toBe(
    'package p\nfunc run() {\n\tcondition := true\n\tif condition {\n\t\twork()\n\t}\n}\n'
  )
})
