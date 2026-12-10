import type { Completion, CompletionSource } from '@codemirror/autocomplete'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { applyLocalEditorSnippet, sourceBodyIndent } from './editor-local-snippet'
import { editorPostfixTemplates, type PostfixTemplate } from './editor-postfix-catalog'
import { findPostfixTarget, postfixKey, type PostfixTarget } from './editor-postfix-target'
import { lspSnippetToCm } from './openidea-snippet'
import { sourceSyntaxLanguage } from './source-syntax-inspection'

const operandMarker = '__mio_postfix_expression__'

function operand(target: PostfixTarget, template: PostfixTemplate) {
  switch (template.requires) {
    case 'statement':
      return target.statement
    case 'return':
      return target.returnable ? target.statement : undefined
    case 'async':
      return target.async ? target.receiver : undefined
    case undefined:
      return target.receiver
  }
}

function enabled(): boolean {
  return useAppStore.getState().settings?.editorPostfixTemplatesEnabled !== false
}

export const editorPostfixCompletion: CompletionSource = (context) => {
  if (!enabled()) {
    return null
  }
  const { state, pos, explicit } = context
  const language = sourceSyntaxLanguage(state)
  const key = postfixKey(state, pos, explicit)
  if (!language || !key) {
    return null
  }
  const candidates = editorPostfixTemplates[language].filter(({ key: label }) =>
    label.startsWith(key.text)
  )
  const target = candidates.length ? findPostfixTarget(state, key) : null
  if (!target) {
    return null
  }
  const section = { name: translate('idePostfix.section', 'Postfix templates'), rank: 99 }
  const options = candidates
    .filter((template) => operand(target, template))
    .map((template): Completion => ({
      label: template.key,
      detail: template.example,
      type: 'text',
      section,
      boost: -10,
      apply(view, completion, from, to) {
        const currentKey = postfixKey(view.state, to, true)
        if (!enabled() || currentKey?.from !== from || !template.key.startsWith(currentKey.text)) {
          return
        }
        const current = findPostfixTarget(view.state, currentKey)
        const range = current?.language === language ? operand(current, template) : undefined
        if (!range) {
          return
        }
        applyLocalEditorSnippet(
          view,
          lspSnippetToCm(template.body, { EXPR: operandMarker }),
          completion,
          range.from,
          template.requires === 'statement' || template.requires === 'return' ? range.to : to,
          {
            marker: operandMarker,
            text: view.state.sliceDoc(range.from, currentKey.from - 1),
            indent: sourceBodyIndent(view.state, range.from, language)
          }
        )
      }
    }))
  return options.length ? { from: key.from, options } : null
}
