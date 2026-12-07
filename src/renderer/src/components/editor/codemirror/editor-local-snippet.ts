import { pickedCompletion, snippet, type Completion } from '@codemirror/autocomplete'
import { isolateHistory } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import {
  ChangeSet,
  Prec,
  StateEffect,
  Transaction,
  type EditorState,
  type TransactionSpec
} from '@codemirror/state'

export function sourceBodyIndent(state: EditorState, from: number, language: string): string {
  const leading = /^[ \t]*/.exec(state.doc.lineAt(from).text)?.[0] ?? ''
  return leading.includes('\t') || language === 'go'
    ? '\t'
    : language === 'python' || language === 'rust'
      ? '    '
      : state.facet(indentUnit)
}

export function applyLocalEditorSnippet(
  view: { readonly state: EditorState; dispatch(spec: TransactionSpec): void },
  template: string,
  completion: Completion | null,
  from: number,
  to: number,
  literal?: { marker: string; text: string; indent: string }
): void {
  const state =
    literal && view.state.facet(indentUnit) !== literal.indent
      ? view.state.update({
          effects: StateEffect.appendConfig.of(Prec.highest(indentUnit.of(literal.indent)))
        }).state
      : view.state
  snippet(template)(
    {
      state,
      dispatch: (tr) => {
        let { changes, selection, effects } = tr
        if (literal) {
          const end = tr.newDoc.length - (state.doc.length - to)
          const inserted = tr.newDoc.sliceString(from, end)
          const offset = inserted.indexOf(literal.marker)
          if (offset === -1 || inserted.lastIndexOf(literal.marker) !== offset) {
            return
          }
          // Fill the operand after snippet parsing to preserve literal syntax and multiline bytes.
          const fill = ChangeSet.of(
            {
              from: from + offset,
              to: from + offset + literal.marker.length,
              insert: literal.text
            },
            tr.newDoc.length
          )
          changes = changes.compose(fill)
          selection = selection?.map(fill)
          effects = StateEffect.mapEffects(effects, fill)
        }
        view.dispatch({
          changes,
          selection,
          effects,
          scrollIntoView: true,
          annotations: [
            ...(completion ? [pickedCompletion.of(completion)] : []),
            Transaction.userEvent.of('input.complete'),
            isolateHistory.of('full')
          ]
        })
      }
    },
    completion,
    from,
    to
  )
}
