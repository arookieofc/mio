import { ensureSyntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'

export function rustTestModuleOffsets(state: EditorState): number[] {
  if (state.doc.length > 256 * 1024) {
    return []
  }
  const tree = ensureSyntaxTree(state, state.doc.length, 50)
  const offsets: number[] = []
  for (let node = tree?.topNode.firstChild; node; node = node.nextSibling) {
    let decorated = node
    let testOnly = false
    while (decorated.name === 'AttributeItem') {
      for (const attribute of decorated.getChildren('Attribute')) {
        const text = state.doc.sliceString(attribute.from, attribute.to)
        testOnly ||= /^#\s*\[\s*cfg\s*\(\s*test\s*\)\s*\]$/u.test(text)
      }
      if (!decorated.lastChild) {
        break
      }
      decorated = decorated.lastChild
    }
    if (
      testOnly &&
      decorated.name === 'ModItem' &&
      decorated.getChild('DeclarationList') &&
      (state.selection.main.head < node.from || state.selection.main.head > node.to)
    ) {
      offsets.push(decorated.getChild('BoundIdentifier')?.from ?? decorated.from)
    }
  }
  return offsets
}
