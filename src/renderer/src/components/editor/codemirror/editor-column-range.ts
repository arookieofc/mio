import { foldedRanges } from '@codemirror/language'
import {
  EditorSelection,
  type EditorState,
  type Line,
  type SelectionRange
} from '@codemirror/state'
import { Direction, type EditorView } from '@codemirror/view'
import { editorDisplayColumn, editorOffsetAtColumn } from './editor-display-columns'

export type ColumnPoint = { line: number; column: number }
export type ColumnRectangle = { anchor: ColumnPoint; head: ColumnPoint }
type Span = { from: number; to: number }

const MAX_COLUMN_LINES = 4096

export function columnPointAt(state: EditorState, offset: number): ColumnPoint {
  const line = state.doc.lineAt(offset)
  return {
    line: line.number,
    column: editorDisplayColumn(line.text, offset - line.from, state.tabSize)
  }
}

export function pointerColumn(view: EditorView, event: MouseEvent): ColumnPoint {
  const offset = view.posAtCoords({ x: event.clientX, y: event.clientY }, false)
  const point = columnPointAt(view.state, offset)
  const line = view.state.doc.line(point.line)
  if (offset !== line.to) {
    return point
  }
  const end = view.coordsAtPos(offset, -1)
  const distance = end
    ? view.textDirectionAt(offset) === Direction.RTL
      ? end.left - event.clientX
      : event.clientX - end.right
    : 0
  const advance =
    view.defaultCharacterWidth > 0
      ? Math.max(0, Math.round(distance / view.defaultCharacterWidth))
      : 0
  return { line: point.line, column: point.column + advance }
}

function visibleSpans(state: EditorState, line: Line) {
  const parts: Span[] = []
  let from = line.from
  let coveringFold: Span | undefined
  foldedRanges(state).between(line.from, line.to, (start, end) => {
    if (end <= line.from || start >= line.to) {
      return
    }
    if (start > from) {
      parts.push({ from, to: start })
    }
    if (start < line.from && end >= line.to) {
      coveringFold = { from: start, to: end }
    }
    from = Math.max(from, end)
  })
  if (from < line.to || (from === line.from && !coveringFold)) {
    parts.push({ from, to: line.to })
  }
  return { parts, coveringFold }
}

function nearestSpan(parts: Span[], anchor: number): Span | null {
  let closest: Span | null = null
  let distance = Infinity
  for (const span of parts) {
    const next = Math.max(0, span.from - anchor, anchor - span.to)
    if (next < distance) {
      closest = span
      distance = next
    }
  }
  return closest
}

export function adjacentColumnLine(state: EditorState, line: number, direction: -1 | 1): number {
  let number = line + direction
  while (number > 0 && number <= state.doc.lines) {
    const { parts, coveringFold } = visibleSpans(state, state.doc.line(number))
    if (parts.length) {
      return number
    }
    if (coveringFold) {
      const boundary = state.doc.lineAt(direction > 0 ? coveringFold.to : coveringFold.from).number
      number = boundary !== number ? boundary : number + direction
    } else {
      number += direction
    }
  }
  return line
}

export function limitColumnRectangle(rectangle: ColumnRectangle): ColumnRectangle {
  const { anchor, head } = rectangle
  const max = MAX_COLUMN_LINES - 1
  const line = Math.max(anchor.line - max, Math.min(anchor.line + max, head.line))
  return { anchor, head: { ...head, line } }
}

export function columnRectangleSelection(
  state: EditorState,
  rectangle: ColumnRectangle
): EditorSelection | null {
  const { anchor, head } = limitColumnRectangle(rectangle)
  const first = Math.min(anchor.line, head.line)
  const last = Math.max(anchor.line, head.line)
  const ranges: SelectionRange[] = []
  let main = 0
  for (let number = first; number <= last; number++) {
    const line = state.doc.line(number)
    const a = line.from + editorOffsetAtColumn(line.text, anchor.column, state.tabSize)
    const h = line.from + editorOffsetAtColumn(line.text, head.column, state.tabSize)
    const span = nearestSpan(visibleSpans(state, line).parts, a)
    if (!span) {
      continue
    }
    ranges.push(
      EditorSelection.range(
        Math.max(span.from, Math.min(span.to, a)),
        Math.max(span.from, Math.min(span.to, h))
      )
    )
    main = head.line >= anchor.line ? ranges.length - 1 : 0
  }
  return ranges.length ? EditorSelection.create(ranges, main) : null
}
