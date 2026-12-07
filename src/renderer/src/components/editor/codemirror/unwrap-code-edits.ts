import { ensureSyntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SourceCodeEdit } from './source-code-edits'
import {
  inspectSourceSyntax,
  sourceSyntaxLanguage,
  type SourceSyntaxNode as Node
} from './source-syntax-inspection'
import {
  MAX_SURROUND_LENGTH,
  sourceStatementContainer,
  type SurroundLanguage
} from './surround-code-targets'
import {
  canKeepUnwrapBranch,
  isBracedBlock,
  unwrapBranches,
  type UnwrapBranchKind
} from './unwrap-code-branches'

type Range = { from: number; to: number }
export type UnwrapCodePlan = {
  kind: UnwrapBranchKind | 'parentheses'
  line: number
  edit: SourceCodeEdit
  original: Range
  retained: Range
}

const parentheses = /^(?:ParenthesizedExpression|ParenthesizedExpr)$/
const optionalParent =
  /^(?:Arguments|ArgList|ArgumentList|AssignStatement|AssignmentExpression|AssignmentExpr|VarDecl|LetDeclaration|LocalVariableDeclaration|VariableDeclaration|VariableDeclarator|InitDeclarator|ReturnStatement|ReturnExpression|ParenthesizedExpression|ParenthesizedExpr)$/
const needsGrouping =
  /^(?:SequenceExpression|CommaExpression|ObjectExpression|LambdaExpression|ArrowFunction|TupleExpression)$/

function unwrapParentheses(state: EditorState, node: Node): UnwrapCodePlan | undefined {
  const open = node.firstChild
  const close = node.lastChild
  const inner = open?.nextSibling
  if (
    !node.parent ||
    !optionalParent.test(node.parent.name) ||
    open?.name !== '(' ||
    close?.name !== ')' ||
    !inner ||
    inner.nextSibling?.from !== close.from ||
    needsGrouping.test(inner.name) ||
    !inspectSourceSyntax(state, node) ||
    state.doc.lineAt(open.from).number !== state.doc.lineAt(close.to).number
  ) {
    return
  }
  const retained = { from: open.to, to: close.from }
  const insert = state.sliceDoc(retained.from, retained.to).trim()
  if (!insert) {
    return
  }
  return {
    kind: 'parentheses',
    line: state.doc.lineAt(node.from).number,
    edit: { from: node.from, to: node.to, insert, selection: { from: 0, to: insert.length } },
    original: { from: node.from, to: node.to },
    retained
  }
}

function bodyRange(node: Node): Range {
  if (isBracedBlock(node) && node.firstChild && node.lastChild?.name === '}') {
    return { from: node.firstChild.to, to: node.lastChild.from }
  }
  if (node.name === 'Body' && node.firstChild?.name === ':') {
    return { from: node.firstChild.to, to: node.to }
  }
  return { from: node.from, to: node.to }
}

function dedentBody(
  state: EditorState,
  range: Range,
  base: string,
  literalLines: ReadonlySet<number>
): { insert: string; retained: Range } | undefined {
  const raw = state.sliceDoc(range.from, range.to)
  if (!raw.trim()) {
    return
  }
  const first = state.doc.lineAt(range.from + raw.length - raw.trimStart().length)
  const last = state.doc.lineAt(range.from + raw.trimEnd().length - 1)
  const lines: { text: string; literal: boolean; inline: boolean }[] = []
  let common: string | undefined
  for (let number = first.number; number <= last.number; number++) {
    const line = state.doc.line(number)
    const from = Math.max(range.from, line.from)
    const to = Math.min(range.to, line.to)
    const text = state.sliceDoc(from, to)
    const literal = literalLines.has(line.from)
    const inline = from !== line.from
    lines.push({ text: to === line.to || literal ? text : text.trimEnd(), literal, inline })
    if (!literal && !inline && text.trim()) {
      const indent = /^[ \t]*/.exec(text)?.[0] ?? ''
      common = common === undefined ? indent : common.slice(0, indent.length)
      while (!indent.startsWith(common)) {
        common = common.slice(0, -1)
      }
    }
  }
  return {
    insert: lines
      .map(({ text, literal, inline }) =>
        literal || !text.trim()
          ? text
          : `${base}${inline ? text.trimStart() : text.slice(common?.length ?? 0)}`
      )
      .join('\n'),
    retained: { from: Math.max(first.from, range.from), to: Math.min(last.to, range.to) }
  }
}

function unwrapBody(
  state: EditorState,
  target: Node,
  body: Node,
  kind: UnwrapBranchKind,
  lang: SurroundLanguage
): UnwrapCodePlan | undefined {
  const original = {
    from: target.from,
    to: target.from + state.sliceDoc(target.from, target.to).trimEnd().length
  }
  const literalLines = new Set<number>()
  if (!inspectSourceSyntax(state, body, literalLines, lang)) {
    return
  }
  const start = state.doc.lineAt(target.from)
  const end = state.doc.lineAt(original.to)
  const base = state.sliceDoc(start.from, target.from)
  const suffix = state.sliceDoc(original.to, end.to)
  const wholeLines = !base.trim() && (!suffix.trim() || /^\s*(?:\/\/|#)/.test(suffix))
  if (!wholeLines) {
    if (kind === 'block' || !isBracedBlock(body)) {
      return
    }
    const retained = { from: body.from, to: body.to }
    const insert = state.sliceDoc(body.from, body.to)
    return {
      kind,
      line: state.doc.lineAt(body.from).number,
      original,
      retained,
      edit: {
        ...original,
        insert,
        selection: { from: 0, to: 0 }
      }
    }
  }
  const result = dedentBody(state, bodyRange(body), base, literalLines)
  if (!result) {
    return
  }
  return {
    kind,
    line: state.doc.lineAt(result.retained.from).number,
    original,
    retained: result.retained,
    edit: {
      from: start.from,
      to: original.to,
      insert: result.insert,
      selection: { from: base.length, to: base.length }
    }
  }
}

export function availableUnwrapPlans(state: EditorState): UnwrapCodePlan[] {
  const lang = sourceSyntaxLanguage(state)
  if (state.readOnly || !lang || state.selection.ranges.length !== 1) {
    return []
  }
  const selection = state.selection.main
  const tree =
    ensureSyntaxTree(state, Math.min(state.doc.length, selection.to + MAX_SURROUND_LENGTH), 25) ??
    ensureSyntaxTree(state, selection.to, 0)
  if (!tree) {
    return []
  }
  const plans: UnwrapCodePlan[] = []
  const direction = !selection.empty && selection.head === selection.to ? -1 : 1
  for (
    let node: Node | null = tree.resolveInner(selection.head, direction);
    node;
    node = node.parent
  ) {
    if (node.to - node.from > MAX_SURROUND_LENGTH || plans.length >= 20) {
      break
    }
    if (
      node.from > selection.from ||
      node.to < selection.to ||
      (node.to === tree.length && tree.length < state.doc.length)
    ) {
      continue
    }
    if (parentheses.test(node.name)) {
      const plan = unwrapParentheses(state, node)
      if (plan) {
        plans.push(plan)
      }
      continue
    }
    const target =
      lang === 'rust' && node.parent?.name === 'ExpressionStatement' ? node.parent : node
    if (!sourceStatementContainer(target.parent, lang)) {
      continue
    }
    const branches = unwrapBranches(node)
    if (!branches.length || !inspectSourceSyntax(state, target, undefined, lang)) {
      continue
    }
    const ordered = branches
      .map((branch) => ({
        branch,
        underCaret: selection.head >= branch.body.from && selection.head <= branch.body.to
      }))
      .sort((a, b) => Number(b.underCaret) - Number(a.underCaret))
    for (const { branch } of ordered) {
      if (canKeepUnwrapBranch(state, branch, lang)) {
        const plan = unwrapBody(state, target, branch.body, branch.kind, lang)
        if (plan) {
          plans.push(plan)
        }
      }
    }
  }
  return plans.slice(0, 20)
}
