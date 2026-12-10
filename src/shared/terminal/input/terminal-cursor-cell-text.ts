import type { TerminalCursorCell, TerminalCursorLine } from './terminal-cursor-line-context'

function finishCursorText(text: string, trimRight: boolean, trailingSpace: boolean): string {
  return trimRight ? text.trimEnd() : trailingSpace ? `${text} ` : text
}

export function readUndimmedCursorText<Cell extends TerminalCursorCell>(
  line: TerminalCursorLine<Cell>,
  fromX: number,
  end: number,
  trimRight: boolean,
  reusableCell?: Cell,
  trailingSpace = false
): string {
  let text = ''
  for (let x = fromX; x < end; x += 1) {
    const cell = line.getCell(x, reusableCell)
    if (!cell || cell.isDim() || cell.getWidth() === 0) {
      continue
    }
    text += cell.getChars() || ' '
  }
  return finishCursorText(text, trimRight, trailingSpace)
}

export function readUndimmedTextAndFirstVisibleStyle<Cell extends TerminalCursorCell>(
  line: TerminalCursorLine<Cell>,
  end: number,
  trimRight: boolean,
  style: 'bold' | 'customForeground',
  reusableCell?: Cell,
  trailingSpace = false
): { text: string; firstVisibleStyle: boolean } {
  let text = ''
  let firstVisibleStyle = false
  let foundVisibleCell = false
  for (let x = 0; x < end; x += 1) {
    const cell = line.getCell(x, reusableCell)
    if (!cell || cell.getWidth() === 0) {
      continue
    }
    const chars = cell.getChars()
    if (!foundVisibleCell && chars.trim()) {
      firstVisibleStyle = style === 'bold' ? Boolean(cell.isBold()) : !cell.isFgDefault()
      foundVisibleCell = true
    }
    if (!cell.isDim()) {
      text += chars || ' '
    }
  }
  return { text: finishCursorText(text, trimRight, trailingSpace), firstVisibleStyle }
}
