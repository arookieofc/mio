import { findClusterBreak } from '@codemirror/state'
import { codePointDisplayWidth } from '../../../../../shared/text/code-point-display-width'

const emojiVariant =
  /\p{Extended_Pictographic}\uFE0F|[0-9#*]\uFE0F?\u20E3|^\p{Regional_Indicator}{2}$/u

function clusterWidth(cluster: string): number {
  if (emojiVariant.test(cluster)) {
    return 2
  }
  let width = 0
  for (const char of cluster) {
    width = Math.max(width, codePointDisplayWidth(char))
  }
  return width
}

function nextCell(text: string, offset: number, column: number, tabSize: number) {
  const char = text.charCodeAt(offset)
  if (char === 9) {
    return { offset: offset + 1, column: column + tabSize - (column % tabSize) }
  }
  if (char < 128 && (offset + 1 === text.length || text.charCodeAt(offset + 1) < 128)) {
    return { offset: offset + 1, column: column + 1 }
  }
  const next = findClusterBreak(text, offset)
  return { offset: next, column: column + clusterWidth(text.slice(offset, next)) }
}

export function editorDisplayColumn(text: string, offset: number, tabSize: number): number {
  let position = { offset: 0, column: 0 }
  while (position.offset < Math.min(text.length, offset)) {
    position = nextCell(text, position.offset, position.column, tabSize)
  }
  return position.column
}

export function editorOffsetAtColumn(
  text: string,
  column: number,
  tabSize: number,
  bias: 'nearest' | 'before' = 'nearest'
): number {
  let position = { offset: 0, column: 0 }
  while (position.column < column && position.offset < text.length) {
    const next = nextCell(text, position.offset, position.column, tabSize)
    if (
      next.column > column &&
      (bias === 'before' || column - position.column < next.column - column)
    ) {
      return position.offset
    }
    position = next
  }
  return position.offset
}

export function stepEditorColumn(
  text: string,
  column: number,
  direction: -1 | 1,
  tabSize: number
): number {
  const offset = editorOffsetAtColumn(text, column, tabSize, 'before')
  const actual = editorDisplayColumn(text, offset, tabSize)
  if (offset === text.length && (direction > 0 || actual < column)) {
    return Math.max(0, column + direction)
  }
  if (direction < 0 && actual < column) {
    return actual
  }
  return editorDisplayColumn(text, findClusterBreak(text, offset, direction > 0), tabSize)
}
