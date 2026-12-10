export type EditorEndOfLine = 'auto' | 'lf' | 'crlf'
export type EditorLineEnding = '\n' | '\r\n'

export const DEFAULT_EDITOR_END_OF_LINE: EditorEndOfLine = 'auto'

export function normalizeEditorEndOfLine(value: unknown): EditorEndOfLine {
  return value === 'lf' || value === 'crlf' ? value : DEFAULT_EDITOR_END_OF_LINE
}

export function detectDominantEol(text: string): '\n' | '\r\n' {
  if (!text.includes('\r')) {
    return '\n'
  }
  const totalLf = (text.match(/\n/g) ?? []).length
  const crlf = (text.match(/\r\n/g) ?? []).length
  const lfOnly = totalLf - crlf
  return crlf > 0 && crlf >= lfOnly ? '\r\n' : '\n'
}

export function toLf(text: string): string {
  return text.replace(/\r\n/g, '\n')
}

export function restoreEol(lfText: string, eol: '\n' | '\r\n'): string {
  return eol === '\r\n' ? lfText.replace(/\n/g, '\r\n') : lfText
}
