export type InlineDiffSuggestionSegment =
  | { kind: 'markdown'; id: string; text: string }
  | { kind: 'suggestion'; id: string; raw: string; suggestion: string; index: number }

const OPEN_FENCE = /^( {0,3})(`{3,})[ \t]*suggestion[ \t]*$/i
const CLOSE_FENCE = /^( {0,3})(`{3,})[ \t]*$/

/** Split a comment body into markdown and fenced ```suggestion blocks, preserving exact source for round-trips. */
export function parseInlineDiffSuggestions(body: string): InlineDiffSuggestionSegment[] {
  const segments: InlineDiffSuggestionSegment[] = []
  let markdownStart = 0
  let cursor = 0
  let lineIndex = 0

  while (cursor < body.length) {
    const line = readLine(body, cursor)
    const open = OPEN_FENCE.exec(stripCarriageReturn(line.text))
    if (!open) {
      cursor = line.next
      lineIndex += 1
      continue
    }
    const bodyLines: string[] = []
    let probe = line.next
    let probeIndex = lineIndex + 1
    let closingLine: Line | undefined
    while (probe < body.length) {
      const candidate = readLine(body, probe)
      const close = CLOSE_FENCE.exec(stripCarriageReturn(candidate.text))
      if (close && close[2].length >= open[2].length) {
        closingLine = candidate
        break
      }
      bodyLines.push(stripCarriageReturn(candidate.text))
      probe = candidate.next
      probeIndex += 1
    }
    if (!closingLine) {
      break
    }

    if (cursor > markdownStart) {
      segments.push({
        kind: 'markdown',
        id: `markdown:${markdownStart}`,
        text: body.slice(markdownStart, cursor)
      })
    }
    segments.push({
      kind: 'suggestion',
      id: `suggestion:${lineIndex}`,
      raw: body.slice(cursor, closingLine.next),
      suggestion: bodyLines.join('\n'),
      index: lineIndex
    })
    cursor = closingLine.next
    markdownStart = closingLine.next
    lineIndex = probeIndex + 1
  }

  if (markdownStart < body.length) {
    segments.push({
      kind: 'markdown',
      id: `markdown:${markdownStart}`,
      text: body.slice(markdownStart)
    })
  }
  return segments
}

type Line = { text: string; next: number }

function readLine(body: string, start: number): Line {
  const newline = body.indexOf('\n', start)
  return newline === -1
    ? { text: body.slice(start), next: body.length }
    : { text: body.slice(start, newline), next: newline + 1 }
}

function stripCarriageReturn(text: string): string {
  return text.endsWith('\r') ? text.slice(0, -1) : text
}

export function inlineDiffSuggestionsToMarkdown(
  segments: readonly InlineDiffSuggestionSegment[]
): string {
  return segments
    .map((segment) => (segment.kind === 'markdown' ? segment.text : segment.raw))
    .join('')
}

/** Removed side for a suggestion preview: an explicit hunk's "-" lines, else the hunk's context. */
export function suggestionBeforeLines(diffHunk: string | undefined): string[] | undefined {
  if (!diffHunk) {
    return undefined
  }
  const lines = diffHunk
    .split('\n')
    .filter((line) => !line.startsWith('@@') && !line.startsWith('\\'))
  const removed = lines.filter((line) => line.startsWith('-')).map((line) => line.slice(1))
  if (removed.length > 0) {
    return removed
  }
  return lines
    .filter((line) => line.startsWith(' ') || !/^[+-]/.test(line))
    .map((line) => line.replace(/^ /, ''))
}
