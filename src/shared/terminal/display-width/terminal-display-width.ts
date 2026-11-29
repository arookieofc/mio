import { codePointDisplayWidth } from '../../text/code-point-display-width'

const ZERO_WIDTH_JOINER = '\u200d'

// Why: approximates Mio's xterm Unicode11 provider (terminal-unicode-provider.ts) by summing per code
// point, where skin-tone modifiers advance and only ZWJ joins glyphs. Post-Unicode-11 emoji stay 2 wide.
export function terminalDisplayWidth(text: string): number {
  let width = 0
  let joinsNext = false
  for (const codePoint of text) {
    if (codePoint === ZERO_WIDTH_JOINER) {
      joinsNext = width > 0
    } else {
      const cells = codePointDisplayWidth(codePoint)
      if (cells) {
        width += joinsNext ? 0 : cells
        joinsNext = false
      }
    }
  }
  return width
}

/** `padEnd` by terminal columns: wide CJK/Hangul cells count as two, combining marks as zero. */
export function padEndToTerminalWidth(text: string, columns: number): string {
  const padding = columns - terminalDisplayWidth(text)
  return padding > 0 ? text + ' '.repeat(padding) : text
}
