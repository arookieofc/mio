import type { EditorView } from '@codemirror/view'
import { translate } from '@/i18n/i18n'
import type {
  EditorSourceCodeEditMode,
  SurroundCodeAction
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { caretPopupAnchor } from './code-navigation-actions'
import { applySourceCodeEdits, type SourceCodeEdit } from './source-code-edits'
import { availableSurroundPlans } from './surround-code-edits'
import { availableUnwrapPlans, type UnwrapCodePlan } from './unwrap-code-edits'
import { previewUnwrapCode } from './unwrap-code-preview'

let nextRequest = 0

type Choice = {
  id: string
  label: string
  detail?: string
  edits: SourceCodeEdit[]
  unwrap?: UnwrapCodePlan
}

function surroundLabel(action: SurroundCodeAction): string {
  switch (action) {
    case 'ifElse':
      return 'if / else'
    case 'tryCatch':
      return 'try / catch'
    case 'tryExcept':
      return 'try / except'
    case 'block':
      return translate('ideSurroundCode.block', 'Block')
    case 'parentheses':
      return translate('ideSurroundCode.parentheses', 'Parentheses')
    case 'if':
    case 'for':
    case 'while':
      return action
  }
}

function unwrapLabel(kind: UnwrapCodePlan['kind']): string {
  switch (kind) {
    case 'if':
      return translate('ideUnwrapCode.if', 'Keep if branch')
    case 'elseif':
      return translate('ideUnwrapCode.elseif', 'Keep else-if branch')
    case 'else':
      return translate('ideUnwrapCode.else', 'Keep else branch')
    case 'loop':
      return translate('ideUnwrapCode.loop', 'Keep loop body')
    case 'try':
      return translate('ideUnwrapCode.try', 'Keep try body')
    case 'catch':
      return translate('ideUnwrapCode.catch', 'Keep catch branch')
    case 'except':
      return translate('ideUnwrapCode.except', 'Keep except branch')
    case 'finally':
      return translate('ideUnwrapCode.finally', 'Keep finally branch')
    case 'block':
      return translate('ideUnwrapCode.block', 'Remove block braces')
    case 'parentheses':
      return translate('ideUnwrapCode.parentheses', 'Remove parentheses')
  }
}

export function openSourceCodeEdit(
  view: EditorView,
  viewId: string,
  isCurrent: () => boolean,
  mode: EditorSourceCodeEditMode
): void {
  if (!isCurrent()) {
    return
  }
  const { state } = view
  const choices: Choice[] =
    mode === 'surround'
      ? availableSurroundPlans(state).map(({ action, edits }) => ({
          id: action,
          label: surroundLabel(action),
          edits
        }))
      : availableUnwrapPlans(state).map((plan, index) => ({
          id: String(index),
          label: unwrapLabel(plan.kind),
          detail: translate('ideUnwrapCode.line', 'Line {{line}}', { line: plan.line }),
          edits: [plan.edit],
          unwrap: plan
        }))
  if (!choices.length) {
    useCodeIntelligenceStore.getState().showStatusHint({
      text:
        mode === 'surround'
          ? translate(
              'ideSurroundCode.noSelection',
              'Place the cursor in a statement or select complete statements or expressions.'
            )
          : translate(
              'ideUnwrapCode.noSelection',
              'Place one cursor inside a block or expression that can be unwrapped.'
            ),
      viewId,
      tone: 'info'
    })
    return
  }
  const stillSelected = () =>
    isCurrent() &&
    !view.state.readOnly &&
    view.state.doc === state.doc &&
    view.state.selection.eq(state.selection)

  const owner = ++nextRequest
  useCodeIntelligenceStore.setState({
    documentationRequest: null,
    chooser: null,
    sourceCodeEditRequest: {
      id: owner,
      mode,
      viewId,
      anchor: caretPopupAnchor(view, state.selection.main.head),
      items: choices.map(({ id, label, detail }) => ({ id, label, detail })),
      restoreFocus: () => {
        if (isCurrent()) {
          view.focus()
        }
      },
      apply: (id) => {
        const choice = choices.find((candidate) => candidate.id === id)
        if (!choice || !stillSelected()) {
          return false
        }
        applySourceCodeEdits(
          view,
          choice.edits,
          mode === 'surround' ? 'input.surround' : 'input.unwrap'
        )
        view.focus()
        return true
      },
      preview:
        mode === 'unwrap'
          ? (id) => {
              if (view.dom.isConnected) {
                const plan =
                  id && stillSelected() ? choices.find((choice) => choice.id === id)?.unwrap : null
                previewUnwrapCode(view, owner, plan || null)
              }
            }
          : undefined
    }
  })
}
