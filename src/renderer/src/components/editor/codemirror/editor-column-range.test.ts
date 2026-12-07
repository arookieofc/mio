import { codeFolding, foldEffect } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { adjacentColumnLine, columnRectangleSelection } from './editor-column-range'
import {
  editorDisplayColumn,
  editorOffsetAtColumn,
  stepEditorColumn
} from './editor-display-columns'

it('maps whole graphemes and tabs to display columns', () => {
  const line = 'a\t中e\u0301🙂Z'
  expect(editorDisplayColumn(line, line.length, 4)).toBe(10)
  expect(editorOffsetAtColumn(line, 5, 4)).toBe(3)
  expect(editorOffsetAtColumn(line, 8, 4)).toBe(7)
  expect(stepEditorColumn(line, 6, 1, 4)).toBe(7)
  expect(stepEditorColumn(line, 7, -1, 4)).toBe(6)
})

it('keeps folded source outside a column edit and stops short lines at their ends', () => {
  const state = EditorState.create({
    doc: 'abcdef\nxx{\n  doNotTouch();\n}\ny\nuvwxyz',
    extensions: [EditorState.allowMultipleSelections.of(true), codeFolding()]
  })
  const folded = state.update({
    effects: foldEffect.of({ from: state.doc.line(2).to, to: state.doc.line(4).to })
  }).state
  expect(adjacentColumnLine(folded, 2, 1)).toBe(5)
  const selection = columnRectangleSelection(folded, {
    anchor: { line: 6, column: 2 },
    head: { line: 1, column: 5 }
  })
  expect(selection?.ranges.map(({ from, to }) => folded.sliceDoc(from, to))).toEqual([
    'cde',
    '{',
    '',
    'wxy'
  ])
  expect(selection && folded.doc.lineAt(selection.main.head).number).toBe(1)
})
