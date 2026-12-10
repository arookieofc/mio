import type { Text, Transaction } from '@codemirror/state'

export type BookmarkAnchor = {
  line: number
  text: number
  before: number | null
  after: number | null
  detached?: true
}

function fingerprint(text: string): number {
  const value = text.trim()
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  }
  return hash >>> 0
}

function lineFingerprint(doc: Text, line: number): number | null {
  return line < 1 || line > doc.lines ? null : fingerprint(doc.line(line).text)
}

export function captureBookmarkAnchor(doc: Text, line: number): BookmarkAnchor {
  return {
    line,
    text: fingerprint(doc.line(line).text),
    before: lineFingerprint(doc, line - 1),
    after: lineFingerprint(doc, line + 1)
  }
}

type PendingMatch = { anchor: BookmarkAnchor; line: number | null; score: number }

/** Reopen at exact matches, then scan once for bookmarks displaced by an external edit. */
export function resolveBookmarkLines(
  doc: Text,
  anchors: readonly BookmarkAnchor[]
): ReadonlyMap<BookmarkAnchor, number> {
  const resolved = new Map<BookmarkAnchor, number>()
  const pending = new Map<number, PendingMatch[]>()
  for (const anchor of anchors) {
    if (
      lineFingerprint(doc, anchor.line) === anchor.text &&
      lineFingerprint(doc, anchor.line - 1) === anchor.before &&
      lineFingerprint(doc, anchor.line + 1) === anchor.after
    ) {
      resolved.set(anchor, anchor.line)
    } else {
      const matches = pending.get(anchor.text) ?? []
      matches.push({ anchor, line: null, score: anchor.detached ? 2 : 0 })
      pending.set(anchor.text, matches)
    }
  }
  if (!pending.size) {
    return resolved
  }

  const lines = doc.iterLines()
  let before: number | null = null
  let current = fingerprint(lines.next().value)
  for (let line = 1; line <= doc.lines; line++) {
    const next = lines.next()
    const after = next.done ? null : fingerprint(next.value)
    const matches = pending.get(current)
    if (matches) {
      for (const match of matches) {
        const score = Number(before === match.anchor.before) + Number(after === match.anchor.after)
        if (score > match.score || (score === match.score && match.line === null)) {
          match.line = line
          match.score = score
        } else if (score === match.score) {
          match.line = -1
        }
      }
    }
    before = current
    current = after ?? 0
  }
  for (const matches of pending.values()) {
    for (const match of matches) {
      if (match.line !== null && match.line > 0) {
        resolved.set(match.anchor, match.line)
      }
    }
  }
  return resolved
}

export function mapBookmarkAnchor(
  tr: Transaction,
  anchor: BookmarkAnchor,
  previousLine: number
): BookmarkAnchor {
  const line = tr.startState.doc.line(previousLine)
  let deleted = false
  tr.changes.iterChanges((from, to, _newFrom, _newTo, insert) => {
    if (
      from < to &&
      insert.lines === 1 &&
      from <= line.from &&
      to >= line.to &&
      (to > line.to || (line.length > 0 && from < line.from))
    ) {
      deleted = true
    }
  })
  if (deleted) {
    return { ...anchor, detached: true }
  }
  const moved = tr.newDoc.lineAt(tr.changes.mapPos(line.from, 1)).number
  const next = captureBookmarkAnchor(tr.newDoc, moved)
  return next.line === anchor.line &&
    next.text === anchor.text &&
    next.before === anchor.before &&
    next.after === anchor.after &&
    !anchor.detached
    ? anchor
    : next
}
