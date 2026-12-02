import { isolateHistory } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import { Transaction, type Text } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { translate as t } from '@/i18n/i18n'
import type { EditorDocumentAction } from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { toLf } from '../../../../../shared/editor/saving/editor-end-of-line'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { sendOpenIdeaDocument } from './openidea-document-rpc'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'

function position(doc: Text, offset: number): OpenIdeaPosition {
  const line = doc.lineAt(offset)
  return { line: line.number - 1, col: offset - line.from }
}

function editOffset(doc: Text, pos: OpenIdeaPosition): number {
  if (
    !Number.isInteger(pos.line) ||
    pos.line < 0 ||
    pos.line >= doc.lines ||
    !Number.isInteger(pos.col) ||
    pos.col < 0 ||
    pos.col > doc.line(pos.line + 1).length
  ) {
    throw new Error(t('ideDocument.invalidRange', 'The provider returned an invalid edit range.'))
  }
  return doc.line(pos.line + 1).from + pos.col
}

async function applyAction(
  document: OpenIdeaEditorDocument,
  view: EditorView,
  doc: Text,
  action: EditorDocumentAction
) {
  const state = view.state
  if (state.doc !== doc || state.readOnly) {
    return
  }
  const selection = state.selection.main
  const scoped = action === 'formatSelection'
  if (scoped && selection.empty) {
    return
  }
  const route = await document.routeFor(doc)
  if (!route || route === 'legacy') {
    throw new Error(t('ideDocument.unavailable', 'The IDE service is unavailable for this file.'))
  }
  if (!route.documentActionsProtocol) {
    throw new Error(
      t('ideDocument.host', 'Update the IDE runtime on this workspace host to use this action.')
    )
  }
  const target = await document.editTarget(
    doc,
    action === 'organizeImports' ? position(doc, selection.head) : undefined
  )
  if (!target || JSON.stringify(target.route) !== JSON.stringify(route)) {
    throw new Error(
      t('ideDocument.changed', 'The document or its host changed. Run the action again.')
    )
  }
  const { handle, version } = target
  const unit = state.facet(indentUnit)
  const insertSpaces = !unit.includes('\t')
  const result = await sendOpenIdeaDocument(
    target.route,
    action !== 'organizeImports'
      ? {
          kind: 'format',
          handle,
          version,
          range: scoped
            ? { start: position(doc, selection.from), end: position(doc, selection.to) }
            : null,
          options: { tabSize: insertSpaces ? unit.length : state.tabSize, insertSpaces }
        }
      : { kind: 'organizeImports', handle, version }
  )
  if (
    !(await target.isOwnerCurrent()) ||
    !target.isCurrent() ||
    view.state.doc !== doc ||
    view.state.readOnly ||
    !view.dom.getClientRects().length ||
    (scoped && !view.state.selection.main.eq(selection)) ||
    result.kind !== 'textEdits'
  ) {
    throw new Error(
      t('ideDocument.changed', 'The document or its host changed. Run the action again.')
    )
  }
  let lastEnd = 0
  const changes = result.edits
    .map((edit) => ({
      from: editOffset(doc, edit.range.start),
      to: editOffset(doc, edit.range.end),
      insert: edit.new_text
    }))
    .sort((a, b) => a.from - b.from || a.to - b.to)
  for (const { from, to } of changes) {
    if (from < lastEnd || to < from) {
      throw new Error(t('ideDocument.invalidRange', 'The provider returned an invalid edit range.'))
    }
    if (scoped && (from < selection.from || to > selection.to)) {
      throw new Error(
        t(
          'ideDocument.outsideSelection',
          'The formatter needs to change text outside the selection. Use Format Document to format the whole file.'
        )
      )
    }
    lastEnd = to
  }
  const edits = changes.filter(({ from, to, insert }) => doc.sliceString(from, to) !== toLf(insert))
  if (edits.length) {
    view.dispatch({
      changes: edits,
      annotations: [isolateHistory.of('full'), Transaction.userEvent.of('input.format')]
    })
  } else {
    useCodeIntelligenceStore
      .getState()
      .showStatusHint({ text: t('ideDocument.noEdits', 'No changes needed.'), tone: 'info' })
  }
}

export function runEditorDocumentAction(
  document: OpenIdeaEditorDocument,
  view: EditorView,
  doc: Text,
  action: EditorDocumentAction
) {
  void applyAction(document, view, doc, action).catch((error: unknown) => {
    useCodeIntelligenceStore.getState().showStatusHint({
      text: error instanceof Error ? error.message : String(error),
      tone: 'warning'
    })
  })
}
