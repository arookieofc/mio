import type { TerminalCursorContext } from './terminal-composer-draft'
import {
  getClippedTerminalLineColumns,
  translateClippedTerminalLine
} from '../viewport/terminal-line-applied-columns'

import type {
  TerminalCursorCell,
  TerminalCursorContextSource
} from './terminal-cursor-line-context'
import {
  readUndimmedCursorText,
  readUndimmedTextAndFirstVisibleStyle
} from './terminal-cursor-cell-text'

export function readTerminalGridCursorLineContext<Cell extends TerminalCursorCell>(
  terminal: TerminalCursorContextSource<Cell>,
  rowsAroundCursor: number
): TerminalCursorContext | null {
  const buffer = terminal.buffer.active
  const cursorRow = buffer.baseY + buffer.cursorY
  const cursorLine = buffer.getLine(cursorRow)
  if (!cursorLine) {
    return null
  }
  const reusableCell = buffer.getNullCell?.()
  const cols = terminal.cols
  const cursorColumns = getClippedTerminalLineColumns(cursorLine, cols, reusableCell)
  const cursorHidden = !terminal.modes.showCursor
  // Why: a hidden native cursor needs screen evidence, read from the cursor cell alone and only then.
  const hiddenCursorEvidence = cursorHidden
    ? {
        activeBuffer: buffer.type,
        cursorInverse:
          buffer.cursorX < (cursorColumns?.textEnd ?? cursorLine.length) &&
          Boolean(cursorLine.getCell(buffer.cursorX, reusableCell)?.isInverse())
      }
    : {}
  const rows: string[] = []
  const typedRows: string[] = []
  const promptGlyphBoldRows: boolean[] = []
  const rowsWrapped: boolean[] = []
  const rowRadius = Math.max(0, Math.floor(rowsAroundCursor))
  // The cursor lives on the live screen; bound by it, not the viewport, so scrollback doesn't cut the input.
  const start = Math.max(buffer.baseY, cursorRow - rowRadius)
  for (let row = start; row <= cursorRow; row += 1) {
    const line = buffer.getLine(row)
    const trimRight = !(buffer.getLine(row + 1)?.isWrapped ?? false)
    const clipped =
      row === cursorRow
        ? cursorColumns
        : line && getClippedTerminalLineColumns(line, cols, reusableCell)
    rows.push(
      line && clipped
        ? translateClippedTerminalLine(line, clipped, trimRight, reusableCell)
        : (line?.translateToString(trimRight) ?? '')
    )
    const scan = line
      ? readUndimmedTextAndFirstVisibleStyle(
          line,
          clipped?.textEnd ?? line.length,
          trimRight,
          'bold',
          reusableCell,
          clipped?.splitWideCell
        )
      : undefined
    typedRows.push(scan?.text ?? '')
    promptGlyphBoldRows.push(scan?.firstVisibleStyle ?? false)
    rowsWrapped.push(line?.isWrapped ?? false)
  }
  const rowsBelow: string[] = []
  const typedRowsBelow: string[] = []
  const rowsBelowWrapped: boolean[] = []
  const rowsBelowCustomForeground: boolean[] = []
  const end = Math.min(buffer.baseY + terminal.rows - 1, cursorRow + rowRadius)
  for (let row = cursorRow + 1; row <= end; row += 1) {
    const line = buffer.getLine(row)
    const trimRight = !(buffer.getLine(row + 1)?.isWrapped ?? false)
    const clipped = line && getClippedTerminalLineColumns(line, cols, reusableCell)
    rowsBelow.push(
      line && clipped
        ? translateClippedTerminalLine(line, clipped, trimRight, reusableCell)
        : (line?.translateToString(trimRight) ?? '')
    )
    const scan = line
      ? readUndimmedTextAndFirstVisibleStyle(
          line,
          clipped?.textEnd ?? line.length,
          trimRight,
          'customForeground',
          reusableCell,
          clipped?.splitWideCell
        )
      : undefined
    typedRowsBelow.push(scan?.text ?? '')
    rowsBelowWrapped.push(line?.isWrapped ?? false)
    rowsBelowCustomForeground.push(scan?.firstVisibleStyle ?? false)
  }
  const trimAfterCursor = !(buffer.getLine(cursorRow + 1)?.isWrapped ?? false)
  const afterCursorEnd = cursorColumns?.textEnd ?? cursorLine.length
  return {
    rows,
    typedRows,
    promptGlyphBoldRows,
    rowsWrapped,
    rowsBelow,
    typedRowsBelow,
    rowsBelowWrapped,
    rowsBelowCustomForeground,
    beforeCursor: cursorColumns
      ? translateClippedTerminalLine(
          cursorLine,
          cursorColumns,
          true,
          reusableCell,
          0,
          buffer.cursorX
        )
      : cursorLine.translateToString(true, 0, buffer.cursorX),
    afterCursor: readUndimmedCursorText(
      cursorLine,
      buffer.cursorX,
      afterCursorEnd,
      trimAfterCursor,
      reusableCell,
      cursorColumns?.splitWideCell && buffer.cursorX <= afterCursorEnd
    ),
    rawAfterCursor: cursorColumns
      ? translateClippedTerminalLine(
          cursorLine,
          cursorColumns,
          trimAfterCursor,
          reusableCell,
          buffer.cursorX
        )
      : cursorLine.translateToString(trimAfterCursor, buffer.cursorX),
    cursorHidden,
    cursorViewportRow: cursorRow - buffer.viewportY,
    ...hiddenCursorEvidence
  }
}
