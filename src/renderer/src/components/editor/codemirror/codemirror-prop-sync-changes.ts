import type { ChangeSpec } from '@codemirror/state'
import { diffChars, diffLines } from 'diff'

function sharedEdges(before: string, after: string) {
  const limit = Math.min(before.length, after.length)
  let start = 0
  while (start < limit && before.charCodeAt(start) === after.charCodeAt(start)) {
    start++
  }
  let end = 0
  while (
    end < limit - start &&
    before.charCodeAt(before.length - end - 1) === after.charCodeAt(after.length - end - 1)
  ) {
    end++
  }
  return { start, end }
}

/** Preserve undo offsets on unchanged text across multi-site workspace edits and other buffer refreshes. */
export function codeMirrorPropSyncChanges(before: string, after: string): ChangeSpec[] {
  const { start, end } = sharedEdges(before, after)
  const oldText = before.slice(start, before.length - end)
  const newText = after.slice(start, after.length - end)
  if (!oldText && !newText) {
    return []
  }
  const replacement = { from: start, to: before.length - end, insert: newText }
  if (!oldText || !newText) {
    return [replacement]
  }

  const parts =
    oldText.length + newText.length <= 128 * 1024
      ? diffChars(oldText, newText, { timeout: 12, maxEditLength: 2048 })
      : diffLines(oldText, newText, { timeout: 12, maxEditLength: 1024 })
  if (!parts) {
    return [replacement]
  }

  const changes: ChangeSpec[] = []
  let offset = start
  let from = start
  let inserted = ''
  function flush() {
    if (from === offset && !inserted) {
      return
    }
    const { start: prefix, end: suffix } = sharedEdges(before.slice(from, offset), inserted)
    changes.push({
      from: from + prefix,
      to: offset - suffix,
      insert: inserted.slice(prefix, inserted.length - suffix)
    })
    inserted = ''
  }
  for (const part of parts) {
    if (part.added) {
      inserted += part.value
    } else if (part.removed) {
      offset += part.value.length
    } else {
      flush()
      offset += part.value.length
      from = offset
    }
  }
  flush()
  return changes
}
