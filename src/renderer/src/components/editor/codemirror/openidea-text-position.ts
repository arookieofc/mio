import type { EditorView } from '@codemirror/view'
import type { Text } from '@codemirror/state'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'

export function openIdeaOffset(doc: Text, pos: OpenIdeaPosition): number | null {
  if (
    !Number.isInteger(pos?.line) ||
    pos.line < 0 ||
    pos.line >= doc.lines ||
    !Number.isInteger(pos.col) ||
    pos.col < 0
  ) {
    return null
  }
  const line = doc.line(pos.line + 1)
  return pos.col <= line.text.replace(/\r$/, '').length ? line.from + pos.col : null
}

const IDENT_CHAR = /[\p{L}\p{N}_$]/u
export function wordAtPosition(
  doc: Text,
  pos: number
): { from: number; to: number; text: string } | null {
  const line = doc.lineAt(pos)
  const rel = pos - line.from
  const text = line.text
  let start = rel
  let end = rel
  if (!IDENT_CHAR.test(text[end] ?? '') && !IDENT_CHAR.test(text[start - 1] ?? '')) {
    return null
  }
  while (start > 0 && IDENT_CHAR.test(text[start - 1] ?? '')) {
    start -= 1
  }
  while (end < text.length && IDENT_CHAR.test(text[end] ?? '')) {
    end += 1
  }
  const word = text.slice(start, end)
  if (!word || /^\d/.test(word)) {
    return null
  }
  return { from: line.from + start, to: line.from + end, text: word }
}

export function posToLineCol(doc: Text, pos: number): { line: number; column: number } {
  const clamped = Math.max(0, Math.min(pos, doc.length))
  const line = doc.lineAt(clamped)
  return { line: line.number, column: clamped - line.from + 1 }
}

export function caretPopupAnchor(view: EditorView, pos?: number): { x: number; y: number } {
  const target = pos ?? view.state.selection.main.head
  const rect = view.coordsAtPos(target)
  if (rect) {
    return { x: rect.left, y: rect.bottom + 6 }
  }
  const box = view.dom.getBoundingClientRect()
  return { x: box.left + 32, y: box.top + 32 }
}
