import { invertedEffects, isolateHistory, redo, undo } from '@codemirror/commands'
import { StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state'

export type WorkspaceHistoryDirection = 'undo' | 'redo'
export type WorkspaceHistoryMarker = { ticket: string; direction: WorkspaceHistoryDirection }

const marker = StateEffect.define<WorkspaceHistoryMarker>()
const noTickets: ReadonlySet<string> = new Set()
const maxAttachedTickets = 64

export const workspaceHistoryMarkerField = StateField.define<ReadonlySet<string>>({
  create: () => noTickets,
  update(tickets, transaction) {
    let attached: Set<string> | undefined
    for (const effect of transaction.effects) {
      if (effect.is(marker) && !tickets.has(effect.value.ticket)) {
        attached ??= new Set(tickets)
        attached.add(effect.value.ticket)
        if (attached.size > maxAttachedTickets) {
          const oldest = attached.values().next()
          if (!oldest.done) {
            attached.delete(oldest.value)
          }
        }
      }
    }
    return attached ?? tickets
  }
})

export const workspaceHistoryMarkerExtensions = [
  workspaceHistoryMarkerField,
  invertedEffects.of((transaction) =>
    transaction.effects.flatMap((effect) =>
      effect.is(marker)
        ? [
            marker.of({
              ticket: effect.value.ticket,
              direction: effect.value.direction === 'undo' ? 'redo' : 'undo'
            })
          ]
        : []
    )
  )
]

export function workspaceHistoryMarkerTransaction(state: EditorState, ticket: string) {
  return state.update({
    effects: marker.of({ ticket, direction: 'redo' }),
    annotations: isolateHistory.of('full')
  })
}

export function peekEditorHistory(state: EditorState, direction: WorkspaceHistoryDirection) {
  let transaction: Transaction | undefined
  const command = direction === 'undo' ? undo : redo
  command({
    state,
    dispatch: (next) => {
      transaction = next
    }
  })
  return transaction
}

export function workspaceHistoryMarkerOf(
  transaction: Transaction
): WorkspaceHistoryMarker | undefined {
  return transaction.effects.find((effect) => effect.is(marker))?.value
}
