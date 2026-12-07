import { ensureSyntaxTree } from '@codemirror/language'
import { sourceBodyIndent } from './editor-local-snippet'
import type { EditorState } from '@codemirror/state'
import type { SourceCodeEdit } from './source-code-edits'
import {
  findSurroundTarget,
  MAX_SURROUND_LENGTH,
  type SurroundLanguage
} from './surround-code-targets'

import { sourceSyntaxLanguage } from './source-syntax-inspection'
import type { SurroundCodeAction } from '@/store/code-intelligence/code-intelligence-types'
type SurroundPlan = { action: SurroundCodeAction; edits: SourceCodeEdit[] }

function wrapStatements(
  state: EditorState,
  range: { from: number; to: number },
  literalLines: ReadonlySet<number>,
  lang: SurroundLanguage,
  action: Exclude<SurroundCodeAction, 'parentheses'>
): SourceCodeEdit {
  const firstLine = state.doc.lineAt(range.from)
  const lastLine = state.doc.lineAt(range.to).number
  const base = /^[ \t]*/.exec(firstLine.text)?.[0] ?? ''
  const childIndent = sourceBodyIndent(state, range.from, lang)
  const body: string[] = []
  for (let number = firstLine.number; number <= lastLine; number++) {
    const line = state.doc.line(number)
    body.push(
      line.text.trim() && !literalLines.has(line.from) ? `${childIndent}${line.text}` : line.text
    )
  }
  const selectedBody = body.join('\n')
  const keyword = action === 'for' || action === 'while' ? action : 'if'
  const condition = 'condition'
  const parens = lang === 'javascript' || lang === 'java' || lang === 'cpp'
  const prefix = `${base}${keyword}${parens ? ' (' : ' '}`
  let header = `${prefix}${condition}${lang === 'python' ? ':' : parens ? ') {' : ' {'}`
  let linesAfter = lang === 'python' ? [] : [`${base}}`]
  let selection = { from: prefix.length, to: prefix.length + condition.length }
  if (action === 'ifElse') {
    linesAfter =
      lang === 'python'
        ? [`${base}else:`, `${base}${childIndent}pass`]
        : [`${base}} else {`, `${base}}`]
  } else if (action === 'tryCatch' || action === 'tryExcept') {
    header = `${base}${lang === 'python' ? 'try:' : 'try {'}`
    linesAfter =
      lang === 'python'
        ? [`${base}except Exception:`, `${base}${childIndent}raise`]
        : [`${base}} catch (error) {`, `${base}${childIndent}throw error`, `${base}}`]
    const afterBody = header.length + 1 + selectedBody.length + 1
    const start =
      afterBody + base.length + (lang === 'python' ? 'except '.length : '} catch ('.length)
    selection = {
      from: start,
      to: start + (lang === 'python' ? 'Exception'.length : 'error'.length)
    }
  } else if (action === 'block') {
    header = `${base}{`
    const start = header.length + 1 + childIndent.length + base.length
    selection = { from: start, to: start }
  }
  return { ...range, insert: [header, selectedBody, ...linesAfter].join('\n'), selection }
}

export function availableSurroundPlans(state: EditorState): SurroundPlan[] {
  const lang = sourceSyntaxLanguage(state)
  if (state.readOnly || !lang || state.selection.ranges.length > 100) {
    return []
  }
  const ranges = state.selection.ranges
  if (ranges.reduce((length, { from, to }) => length + to - from, 0) > MAX_SURROUND_LENGTH) {
    return []
  }
  const end = ranges.at(-1)?.to ?? state.selection.main.to
  const tree = ensureSyntaxTree(state, state.doc.lineAt(end).to, 25)
  if (!tree) {
    return []
  }
  const targets = ranges.map((range) => findSurroundTarget(state, tree, range, lang))
  const actions: SurroundCodeAction[] = ['if', 'ifElse', lang === 'go' ? 'for' : 'while']
  if (lang === 'javascript') {
    actions.push('tryCatch')
  } else if (lang === 'python') {
    actions.push('tryExcept')
  }
  if (lang !== 'python') {
    actions.push('block')
  }
  actions.push('parentheses')
  return actions.flatMap((action): SurroundPlan[] => {
    const edits: SourceCodeEdit[] = []
    let length = 0
    for (const target of targets) {
      const range = action === 'parentheses' ? target.expression : target.statements
      if (!range || (edits.at(-1)?.to ?? 0) > range.from) {
        return []
      }
      length += range.to - range.from
      if (length > MAX_SURROUND_LENGTH) {
        return []
      }
      if (action === 'parentheses') {
        const text = state.sliceDoc(range.from, range.to)
        edits.push({
          ...range,
          insert: `(${text})`,
          selection: { from: 1, to: text.length + 1 }
        })
      } else {
        edits.push(wrapStatements(state, range, target.literalLines, lang, action))
      }
    }
    return [{ action, edits }]
  })
}
