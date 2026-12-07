import { isolateHistory } from '@codemirror/commands'
import { EditorSelection } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'

export type SourceCodeEdit = {
  from: number
  to: number
  insert: string
  selection: { from: number; to: number }
}

export function applySourceCodeEdits(
  view: EditorView,
  edits: SourceCodeEdit[],
  userEvent: 'input.surround' | 'input.unwrap' | 'input.safeDelete'
): void {
  const { state } = view
  const changes = state.changes(edits.map(({ from, to, insert }) => ({ from, to, insert })))
  const selection = edits.map((edit) => {
    const start = changes.mapPos(edit.from, -1)
    return EditorSelection.range(start + edit.selection.from, start + edit.selection.to)
  })
  view.dispatch({
    changes,
    selection: EditorSelection.create(selection, state.selection.mainIndex),
    scrollIntoView: true,
    annotations: isolateHistory.of('full'),
    userEvent
  })
}
