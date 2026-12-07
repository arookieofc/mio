import { EditorState, Transaction } from '@codemirror/state'
import { history, isolateHistory } from '@codemirror/commands'
import { expect, it } from 'vitest'
import { codeMirrorPropSyncChanges } from './codemirror-prop-sync-changes'
import {
  peekEditorHistory,
  workspaceHistoryMarkerExtensions,
  workspaceHistoryMarkerOf,
  workspaceHistoryMarkerTransaction
} from './workspace-edit-history-markers'

it('keeps normal edits on both sides of a grouped workspace edit without restoring a file by itself', () => {
  let state = EditorState.create({
    doc: 'old\nmiddle\nold\n',
    extensions: [history(), workspaceHistoryMarkerExtensions]
  })
  state = state.update({
    changes: { from: 4, insert: 'local ' },
    annotations: isolateHistory.of('full')
  }).state
  state = workspaceHistoryMarkerTransaction(state, 'workspace-edit').state

  const sync = (text: string) => {
    state = state.update({
      changes: codeMirrorPropSyncChanges(state.doc.toString(), text),
      annotations: Transaction.addToHistory.of(false)
    }).state
  }
  sync('renamed\nlocal middle\nrenamed\n')
  state = state.update({ changes: { from: state.doc.length, insert: 'later\n' } }).state

  const later = peekEditorHistory(state, 'undo')!
  expect(workspaceHistoryMarkerOf(later)).toBeUndefined()
  state = later.state
  expect(state.doc.toString()).toBe('renamed\nlocal middle\nrenamed\n')

  const groupedUndo = peekEditorHistory(state, 'undo')!
  expect(workspaceHistoryMarkerOf(groupedUndo)).toEqual({
    ticket: 'workspace-edit',
    direction: 'undo'
  })
  expect(groupedUndo.docChanged).toBe(false)
  state = groupedUndo.state
  sync('old\nlocal middle\nold\n')

  const earlier = peekEditorHistory(state, 'undo')!
  expect(earlier.state.doc.toString()).toBe('old\nmiddle\nold\n')
  const groupedRedo = peekEditorHistory(state, 'redo')!
  expect(workspaceHistoryMarkerOf(groupedRedo)).toEqual({
    ticket: 'workspace-edit',
    direction: 'redo'
  })
  expect(groupedRedo.docChanged).toBe(false)
})
