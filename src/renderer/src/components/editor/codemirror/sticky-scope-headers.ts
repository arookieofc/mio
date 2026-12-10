import { foldNodeProp, syntaxTree, syntaxTreeAvailable } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import { caretTrail, type EditorOutlineSymbol } from './editor-outline-symbols'

export type StickyScopeHeader = { line: number; position: number; text: string }

const scopeKinds = new Set([
  'class',
  'constructor',
  'enum',
  'function',
  'interface',
  'method',
  'module',
  'namespace',
  'struct',
  'trait'
])

/** Find the scope chain without parsing offscreen text or querying a language server. */
export function stickyScopeHeaders(
  state: EditorState,
  at: number,
  outline: readonly EditorOutlineSymbol[]
): StickyScopeHeader[] {
  const doc = state.doc
  const blockLine = doc.lineAt(at).number
  const headers = new Map<number, StickyScopeHeader>()
  function add(position: number) {
    const line = doc.lineAt(position)
    if (line.number < blockLine && line.length && !headers.has(line.number)) {
      headers.set(line.number, { line: line.number, position, text: line.text.slice(0, 512) })
    }
  }
  for (const symbol of caretTrail(outline, at)) {
    if (scopeKinds.has(symbol.kind)) {
      add(symbol.declaration)
    }
  }
  if (syntaxTreeAvailable(state, at)) {
    for (let node = syntaxTree(state).resolveInner(at, 1); node;) {
      const parent = node.parent
      const fold =
        !/(?:Comment|String|SpecList)/u.test(node.name) &&
        node.type.prop(foldNodeProp)?.(node, state)
      if (fold && fold.from < at && at < fold.to) {
        let line = doc.lineAt(fold.from)
        if (
          line.text.trim() === '{' &&
          parent &&
          /(?:Declaration|Definition|Expression|Method|Constructor)$/u.test(parent.name)
        ) {
          line = doc.lineAt(parent.from)
        }
        const column = line.text.search(/\S/u)
        if (column >= 0) {
          add(line.from + column)
        }
      }
      if (!parent) {
        break
      }
      node = parent
    }
  }
  return [...headers.values()].sort((a, b) => a.line - b.line)
}
