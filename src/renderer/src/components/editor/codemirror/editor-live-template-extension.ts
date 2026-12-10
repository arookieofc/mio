import type { Completion, CompletionSource } from '@codemirror/autocomplete'
import { syntaxTree, syntaxTreeAvailable } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import {
  editorTemplateAbbreviation,
  MAX_EDITOR_TEMPLATE_ABBREVIATION,
  readEditorLiveTemplates
} from '../../../../../shared/editor/editor-live-templates'
import { editorTemplatesForFile } from './editor-live-template-catalog'
import { applyLocalEditorSnippet } from './editor-local-snippet'
import { lspSnippetToCm, snippetVariables } from './openidea-snippet'

type TemplateContext = { language: string; filePath: string }

const wordCharacter = /^[\p{L}\p{N}\p{M}_$]/u

function templateSite(state: EditorState, position: number, allowEmpty: boolean) {
  if (
    state.readOnly ||
    state.selection.ranges.length !== 1 ||
    !state.selection.main.empty ||
    !syntaxTreeAvailable(state, position)
  ) {
    return null
  }
  const line = state.doc.lineAt(position)
  const column = position - line.from
  const word =
    line.text
      .slice(Math.max(0, column - MAX_EDITOR_TEMPLATE_ABBREVIATION - 1), column)
      .match(/[\p{L}\p{N}\p{M}_$]+$/u)?.[0] ?? ''
  if (word ? !editorTemplateAbbreviation.test(word) : !allowEmpty) {
    return null
  }
  const from = position - word.length
  const before = line.text.slice(from - line.from - 1, from - line.from)
  const after = line.text.slice(column, column + 2)
  if (/[.:]/.test(before) || wordCharacter.test(before) || wordCharacter.test(after)) {
    return null
  }
  for (let node = syntaxTree(state).resolveInner(position, -1); node.parent; node = node.parent) {
    if (/^(?:Interpolation|TemplateSubstitution|FormatReplacement)$/.test(node.name)) {
      break
    }
    if (/Comment|String|RegExp|Regex|CharacterLiteral|JSXText/.test(node.name)) {
      return null
    }
  }
  return { from, word }
}

function liveTemplates(context: TemplateContext) {
  return editorTemplatesForFile(
    readEditorLiveTemplates(useAppStore.getState().settings?.editorLiveTemplates),
    context.language,
    context.filePath
  )
}

function applyLiveTemplate(
  view: EditorView,
  completion: Completion | null,
  path: string,
  body: string,
  from: number,
  to: number
) {
  applyLocalEditorSnippet(
    view,
    lspSnippetToCm(body, snippetVariables(path.replaceAll('\\', '/'))),
    completion,
    from,
    to
  )
}

export function createLiveTemplateSource(getContext: () => TemplateContext): CompletionSource {
  return (context) => {
    const site = templateSite(context.state, context.pos, context.explicit)
    const file = getContext()
    const templates = site && liveTemplates(file)
    if (!site || !templates) {
      return null
    }
    return {
      from: site.from,
      options: Object.entries(templates).map(([label, body]): Completion => ({
        label,
        type: 'text',
        detail: translate('ideLiveTemplates.completion', 'Live template'),
        apply(view, completion, from, to) {
          if (templateSite(view.state, to, true)?.from === from) {
            applyLiveTemplate(view, completion, file.filePath, body, from, to)
          }
        }
      }))
    }
  }
}

export function createExpandLiveTemplate(getContext: () => TemplateContext) {
  return (view: EditorView): boolean => {
    if (useAppStore.getState().settings?.editorLiveTemplateTabExpansion === false) {
      return false
    }
    const position = view.state.selection.main.head
    const site = templateSite(view.state, position, false)
    if (!site) {
      return false
    }
    const file = getContext()
    const templates = liveTemplates(file)
    const body = templates && Object.hasOwn(templates, site.word) ? templates[site.word] : undefined
    if (!body) {
      return false
    }
    applyLiveTemplate(view, null, file.filePath, body, site.from, position)
    return true
  }
}
