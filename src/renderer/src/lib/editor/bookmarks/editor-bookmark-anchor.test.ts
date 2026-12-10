import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import {
  captureBookmarkAnchor,
  mapBookmarkAnchor,
  resolveBookmarkLines
} from './editor-bookmark-anchor'

describe('editor bookmark anchors', () => {
  it('moves with a line insertion and finds the original amid repeated text after reopening', () => {
    const start = EditorState.create({ doc: 'before\nreturn total\nafter' })
    const anchor = captureBookmarkAnchor(start.doc, 2)
    const shifted = start.update({ changes: { from: 0, insert: 'header\n' } })
    const moved = mapBookmarkAnchor(shifted, anchor, 2)
    expect(moved.line).toBe(3)
    const reopened = EditorState.create({
      doc: 'extra\nheader\nreturn total\nseparator\nbefore\nreturn total\nafter'
    })
    const preceding = captureBookmarkAnchor(shifted.newDoc, 2)
    const positions = resolveBookmarkLines(reopened.doc, [moved, preceding])
    expect(positions.get(moved)).toBe(6)
    expect(positions.get(preceding)).toBe(5)
  })

  it('keeps a deleted line available for undo without jumping to a duplicate', () => {
    const start = EditorState.create({
      doc: 'before\nreturn total\nafter\n\nother\nreturn total\nend'
    })
    const anchor = captureBookmarkAnchor(start.doc, 2)
    const deleted = start.update({
      changes: { from: start.doc.line(2).from, to: start.doc.line(3).from }
    })
    const detached = mapBookmarkAnchor(deleted, anchor, 2)
    expect(resolveBookmarkLines(deleted.newDoc, [detached]).has(detached)).toBe(false)
    const restored = deleted.state.update({ changes: deleted.changes.invert(start.doc) })
    expect(resolveBookmarkLines(restored.newDoc, [detached]).get(detached)).toBe(2)
  })
})
