import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { findPostfixTarget, postfixKey } from './editor-postfix-target'

it('distinguishes the member receiver from the complete statement and excludes optional chains', () => {
  const source = 'function work() {\n  loggedIn && ready().if;\n}'
  const pos = source.indexOf(';')
  const state = EditorState.create({
    doc: source,
    selection: { anchor: pos },
    extensions: [javascript()]
  })
  const key = postfixKey(state, pos, false)
  const target = key && findPostfixTarget(state, key)
  expect(target && state.sliceDoc(target.receiver.from, target.key.from - 1)).toBe('ready()')
  expect(target?.statement && state.sliceDoc(target.statement.from, target.statement.to)).toBe(
    'loggedIn && ready().if;'
  )

  const chain = EditorState.create({ doc: 'ready?.not', extensions: [javascript()] })
  const chainKey = postfixKey(chain, chain.doc.length, false)
  expect(chainKey && findPostfixTarget(chain, chainKey)).toBeNull()
})

it('parses a keyword suffix in Python without absorbing multiline literal bytes', () => {
  const source = 'def run():\n    read("""one\n two\n""").if\n'
  const pos = source.lastIndexOf('\n')
  const state = EditorState.create({
    doc: source,
    selection: { anchor: pos },
    extensions: [python()]
  })
  const key = postfixKey(state, pos, false)
  const target = key && findPostfixTarget(state, key)
  expect(target?.statement && state.sliceDoc(target.statement.from, target.key.from - 1)).toBe(
    'read("""one\n two\n""")'
  )
})
