import type { syntaxTree } from '@codemirror/language'
import type { EditorState, SelectionRange } from '@codemirror/state'
import {
  inspectSourceSyntax,
  isAutomaticGoSemicolon,
  type SourceSyntaxLanguage
} from './source-syntax-inspection'
type Tree = ReturnType<typeof syntaxTree>
type SyntaxNode = Tree['topNode']

type Range = { from: number; to: number }
export type SurroundTarget = { expression?: Range; statements?: Range; literalLines: Set<number> }

const containers = {
  javascript: ['Block', 'Script'],
  python: ['Body', 'Script'],
  go: ['Block'],
  rust: ['Block'],
  java: ['Block'],
  cpp: ['CompoundStatement']
}

export type SurroundLanguage = SourceSyntaxLanguage

const specificStatements = {
  javascript: ['VariableDeclaration'],
  python: [],
  go: ['VarDecl', 'ConstDecl'],
  rust: ['LetDeclaration', 'MacroInvocation'],
  java: ['LocalVariableDeclaration'],
  cpp: ['Declaration']
} satisfies Record<SurroundLanguage, string[]>

const comment = /^(?:LineComment|BlockComment|Comment)$/
const excludedStatement = /^(?:CaseStatement|LabeledStatement|LabelStatement|EmptyStatement)$/

export function sourceStatementContainer(node: SyntaxNode | null, lang: SurroundLanguage): boolean {
  const allowed: readonly string[] = containers[lang]
  return node !== null && allowed.includes(node.name)
}

function statement(node: SyntaxNode, lang: SurroundLanguage): boolean {
  const declaration: readonly string[] = specificStatements[lang]
  return (
    declaration.includes(node.name) ||
    (node.name.endsWith('Statement') && !excludedStatement.test(node.name))
  )
}

function statementAt(tree: Tree, pos: number, side: -1 | 1, lang: SurroundLanguage) {
  for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
    if (
      sourceStatementContainer(node.parent, lang) &&
      (statement(node, lang) || comment.test(node.name))
    ) {
      return node
    }
  }
  return null
}

function trimSelection(state: EditorState, range: Range): Range {
  const selected = state.sliceDoc(range.from, range.to)
  const leading = selected.length - selected.trimStart().length
  return {
    from: range.from + leading,
    to: Math.max(range.from + leading, range.from + selected.trimEnd().length)
  }
}

function selectedExpression(tree: Tree, bounds: Range): SyntaxNode | undefined {
  if (bounds.from === bounds.to) {
    return
  }
  for (let node: SyntaxNode | null = tree.resolveInner(bounds.from, 1); node; node = node.parent) {
    if (node.to > bounds.to) {
      break
    }
    if (
      node.from === bounds.from &&
      node.to === bounds.to &&
      /(?:Expression|Expr|Exp|Literal)$/.test(node.name) &&
      !/(?:Statement|Type|Pattern|Parenthesized|Tuple)/.test(node.name)
    ) {
      return node
    }
  }
  return undefined
}

function selectedStatements(
  state: EditorState,
  tree: Tree,
  bounds: Range,
  explicit: boolean,
  lang: SurroundLanguage,
  literalLines: Set<number>
): Range | undefined {
  const first = statementAt(tree, bounds.from, 1, lang)
  const last = explicit ? statementAt(tree, bounds.to, -1, lang) : first
  const container = first?.parent
  const endContainer = last?.parent
  if (
    !first ||
    !last ||
    !container ||
    !endContainer ||
    container.type !== endContainer.type ||
    container.from !== endContainer.from ||
    container.to !== endContainer.to
  ) {
    return
  }
  if (last.to - first.from > MAX_SURROUND_LENGTH) {
    return
  }
  const end = last.from + state.sliceDoc(last.from, last.to).trimEnd().length
  if (explicit && (bounds.from !== first.from || bounds.to !== end)) {
    return
  }
  let hasStatement = false
  for (let node: SyntaxNode | null = first; node && node.from < end; node = node.nextSibling) {
    if (isAutomaticGoSemicolon(state, node, lang)) {
      continue
    }
    const isStatement = statement(node, lang)
    if (
      (!isStatement && !comment.test(node.name)) ||
      !inspectSourceSyntax(state, node, literalLines)
    ) {
      return
    }
    hasStatement ||= isStatement
  }
  if (!hasStatement) {
    return
  }
  const firstLine = state.doc.lineAt(first.from)
  const lastLine = state.doc.lineAt(end)
  const suffix = state.sliceDoc(end, lastLine.to)
  const trailingComment = lang === 'python' ? /^\s*#/ : /^\s*\/\//
  if (
    state.sliceDoc(firstLine.from, first.from).trim() ||
    (suffix.trim() && !trailingComment.test(suffix)) ||
    (lastLine.to >= tree.length && tree.length < state.doc.length)
  ) {
    return
  }
  return { from: firstLine.from, to: lastLine.to }
}

export const MAX_SURROUND_LENGTH = 64_000

export function findSurroundTarget(
  state: EditorState,
  tree: Tree,
  range: SelectionRange,
  lang: SurroundLanguage
): SurroundTarget {
  const literalLines = new Set<number>()
  if (range.to - range.from > MAX_SURROUND_LENGTH) {
    return { literalLines }
  }
  const caretLine = state.doc.lineAt(range.head)
  const leading = /^[ \t]*/.exec(caretLine.text)?.[0].length ?? 0
  const lineEnd = caretLine.from + caretLine.text.trimEnd().length
  const bounds = range.empty
    ? { from: Math.max(caretLine.from + leading, Math.min(range.head, lineEnd - 1)), to: lineEnd }
    : trimSelection(state, range)
  if (bounds.from >= bounds.to) {
    return { literalLines }
  }
  const expression = range.empty ? undefined : selectedExpression(tree, bounds)
  return {
    expression:
      expression && inspectSourceSyntax(state, expression)
        ? { from: expression.from, to: expression.to }
        : undefined,
    statements: selectedStatements(state, tree, bounds, !range.empty, lang, literalLines),
    literalLines
  }
}
