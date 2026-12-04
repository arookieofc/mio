import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'

export function breakpointLineHasCode(state: EditorState, line: number): boolean {
  const { from, to, text } = state.doc.line(line)
  if (!text.trim()) {
    return false
  }
  const tree = ensureSyntaxTree(state, to, 20) ?? syntaxTree(state)
  for (let pos = from; pos < to; pos++) {
    if (/\s/.test(text.charAt(pos - from))) {
      continue
    }
    let node = tree.resolveInner(pos, 1)
    while (node.parent && !/comment/i.test(node.name)) {
      node = node.parent
    }
    if (!/comment/i.test(node.name)) {
      return true
    }
    pos = Math.max(pos, node.to - 1)
  }
  return false
}
