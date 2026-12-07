import type { Text } from '@codemirror/state'
import type { OpenIdeaOutlineItem } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { openIdeaOffset } from './openidea-text-position'

export type EditorOutlineSymbol = {
  name: string
  kind: string
  from: number
  to: number
  declaration: number
  children: EditorOutlineSymbol[]
}

export function outlineSymbols(
  doc: Text,
  items: readonly OpenIdeaOutlineItem[],
  depth = 0
): EditorOutlineSymbol[] {
  if (!Array.isArray(items) || depth >= 64) {
    return []
  }
  return items.flatMap((item) => {
    if (!item || typeof item.name !== 'string' || !item.name) {
      return []
    }
    const from = openIdeaOffset(doc, item.range?.start)
    const to = openIdeaOffset(doc, item.range?.end)
    const declaration = openIdeaOffset(doc, item.selection_range?.start)
    const children = outlineSymbols(doc, item.children, depth + 1)
    if (from === null || to === null || from > to || declaration === null) {
      return children
    }
    return [{ name: item.name, kind: item.kind, from, to, declaration, children }]
  })
}

export function caretTrail(roots: readonly EditorOutlineSymbol[], caret: number) {
  const trail: EditorOutlineSymbol[] = []
  let siblings = roots
  while (siblings.length) {
    let closest: EditorOutlineSymbol | undefined
    for (const symbol of siblings) {
      if (
        symbol.from <= caret &&
        (caret < symbol.to || caret === symbol.from) &&
        (!closest || symbol.to - symbol.from < closest.to - closest.from)
      ) {
        closest = symbol
      }
    }
    if (!closest) {
      break
    }
    trail.push(closest)
    siblings = closest.children
  }
  return trail
}
