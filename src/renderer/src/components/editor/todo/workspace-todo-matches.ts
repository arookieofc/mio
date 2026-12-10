import type { SearchMatch } from '../../../../../shared/file-search/code-search-types'

const MARKERS = ['TODO', 'FIXME', 'HACK', 'XXX'] as const
const markerPattern = `\\b(?:${MARKERS.join('|')})\\b`
export const WORKSPACE_TODO_QUERY = `(^[ \t]*\\*|//|/\\*|<!--|#|--).*\\b(${MARKERS.join('|')})\\b`
export const WORKSPACE_TODO_LIMIT = 1000

export type TodoMatch = {
  line: number
  column: number
  text: string
}

const lineTokens =
  /"(?:\\.|[^"\\])*(?:"|$)|'(?:\\.|[^'\\])*(?:'|$)|`(?:\\.|[^`\\])*(?:`|$)|\/\/|\/\*|<!--|#|--|^[ \t]*\*(?!\S)/g

function scanLine(
  text: string,
  line: number,
  columnOffset: number,
  limit = WORKSPACE_TODO_LIMIT
): TodoMatch[] {
  const results: TodoMatch[] = []
  const tokens = new RegExp(lineTokens)
  for (let token = tokens.exec(text); token; token = tokens.exec(text)) {
    const start = token.index
    if (/^["'`]/.test(token[0])) {
      continue
    }
    const opener = token[0]
    if ((opener === '#' || opener === '--') && start > 0 && !/\s/.test(text[start - 1])) {
      continue
    }
    const contentStart = start + opener.length
    const closer =
      opener === '<!--' ? '-->' : opener === '/*' || opener.trim() === '*' ? '*/' : null
    const end = closer ? text.indexOf(closer, contentStart) : -1
    tokens.lastIndex = end === -1 ? text.length : end + (closer?.length ?? 0)
    const comment = text.slice(contentStart, end === -1 ? text.length : end)
    for (const match of comment.matchAll(new RegExp(markerPattern, 'g'))) {
      results.push({
        line,
        column: columnOffset + contentStart + match.index + 1,
        text: comment.slice(match.index, match.index + 240).trimEnd()
      })
      if (results.length >= limit) {
        return results
      }
    }
  }
  return results
}

export function todosFromSearchMatches(matches: readonly SearchMatch[]): TodoMatch[] {
  const seen = new Map<string, TodoMatch>()
  for (const match of matches) {
    const displayColumn = match.displayColumn ?? match.column
    const offset = match.column - displayColumn
    // A clipped prefix can start inside a string. Resume at the comment marker found by the search.
    const start = offset > 0 && match.lineContent.startsWith('…') ? displayColumn - 1 : 0
    for (const todo of scanLine(match.lineContent.slice(start), match.line, offset + start)) {
      if (todo.column > 0) {
        seen.set(`${todo.line}:${todo.column}`, todo)
      }
    }
  }
  return Array.from(seen.values()).sort((a, b) => a.line - b.line || a.column - b.column)
}

export function todosFromDraft(text: string, limit = WORKSPACE_TODO_LIMIT): TodoMatch[] {
  const matches: TodoMatch[] = []
  const lines = text.split(/\r\n|\n|\r/)
  const candidate = new RegExp(markerPattern)
  for (let index = 0; index < lines.length && matches.length < limit; index++) {
    const line = lines[index]
    if (candidate.test(line)) {
      matches.push(...scanLine(line, index + 1, 0, limit - matches.length))
    }
  }
  return matches
}
