import { ensureSyntaxTree, type syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import {
  inspectSourceSyntax,
  sourceSyntaxLanguage,
  type SourceSyntaxLanguage,
  type SourceSyntaxNode as Node
} from './source-syntax-inspection'
import { sourceStatementContainer } from './surround-code-targets'

const MAX_KEY_LENGTH = 16
const MAX_EXPRESSION_LENGTH = 16_384
const neutralMember = 'mioPostfixOperand'

type Range = { from: number; to: number }
export type PostfixKey = { from: number; to: number; text: string }
export type PostfixTarget = {
  language: SourceSyntaxLanguage
  key: PostfixKey
  receiver: Range
  statement?: Range
  returnable: boolean
  async: boolean
}

const memberType = /^(?:MemberExpression|SelectorExpr|FieldExpression|FieldAccess)$/
const largerExpression =
  /^(?:BinaryExpression|BinaryExp|UnaryExpression|UnaryExpr|ConditionalExpression|AwaitExpression|YieldExpression)$/
const expressionStatement = /^(?:ExpressionStatement|ExprStatement)$/
const functionType =
  /^(?:FunctionDeclaration|FunctionExpression|FunctionDefinition|FunctionDecl|FunctionItem|MethodDeclaration|MethodDefinition|MethodDecl|ArrowFunction|LambdaExpression|ClosureExpression)$/
const nonValueContext =
  /^(?:TypeDef|TypeAnnotation|TypeArguments|TypeAliasDeclaration|IndexedType|TypeApplication|ImportDeclaration|ImportStatement)$/
const classBoundary = /^(?:ClassDeclaration|ClassDefinition|ClassExpression|ClassBody)$/

export function postfixKey(state: EditorState, pos: number, explicit: boolean): PostfixKey | null {
  if (state.readOnly || state.selection.ranges.length !== 1 || !state.selection.main.empty) {
    return null
  }
  const line = state.doc.lineAt(pos)
  const match = /\.([a-z]*)$/.exec(
    state.sliceDoc(Math.max(line.from, pos - MAX_KEY_LENGTH - 1), pos)
  )
  if (
    !match ||
    (!match[1] && !explicit) ||
    /^[\p{ID_Continue}$]/u.test(state.sliceDoc(pos, Math.min(pos + 2, line.to)))
  ) {
    return null
  }
  return { from: pos - match[1].length, to: pos, text: match[1] }
}

function memberAt(
  tree: ReturnType<typeof syntaxTree>,
  doc: EditorState['doc'],
  dot: number,
  end: number
) {
  for (
    let node: Node | null = tree.resolveInner(end, -1);
    node && node.to === end;
    node = node.parent
  ) {
    const receiver = node.firstChild
    if (
      memberType.test(node.name) &&
      node.lastChild?.from === dot + 1 &&
      receiver &&
      receiver.from < receiver.to &&
      doc.sliceString(receiver.to, dot + 1) === '.'
    ) {
      return { node, receiver }
    }
  }
  return null
}

function expressionStatementRange(
  state: EditorState,
  member: Node,
  key: PostfixKey,
  language: SourceSyntaxLanguage
): Range | undefined {
  let expression = member
  while (expression.parent?.to === member.to && largerExpression.test(expression.parent.name)) {
    expression = expression.parent
  }
  const container = expression.parent
  if (
    (!container ||
      !expressionStatement.test(container.name) ||
      !sourceStatementContainer(container.parent, language)) &&
    !(language === 'rust' && sourceStatementContainer(container, language))
  ) {
    return
  }
  const start = state.doc.lineAt(expression.from)
  const end = state.doc.lineAt(key.to)
  const rest = state.sliceDoc(key.to, end.to)
  const trailing = /^[ \t]*(;)?[ \t]*/.exec(rest)
  const suffix = rest.slice(trailing?.[0].length ?? 0)
  const comment = language === 'python' ? '#' : '//'
  if (
    state.sliceDoc(start.from, expression.from).trim() ||
    (suffix && !suffix.startsWith(comment)) ||
    key.to - expression.from > MAX_EXPRESSION_LENGTH
  ) {
    return
  }
  return { from: expression.from, to: key.to + (trailing?.[1] ? trailing[0].trimEnd().length : 0) }
}

function scopeOf(node: Node): Pick<PostfixTarget, 'returnable' | 'async'> | null {
  let canReturn = false
  let async = false
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (nonValueContext.test(parent.name)) {
      return null
    }
    if (classBoundary.test(parent.name)) {
      break
    }
    if (functionType.test(parent.name)) {
      canReturn = true
      async = parent.getChild('async') !== null
      break
    }
  }
  return { returnable: canReturn, async }
}

export function findPostfixTarget(state: EditorState, key: PostfixKey): PostfixTarget | null {
  const language = sourceSyntaxLanguage(state)
  const dot = key.from - 1
  if (!language || dot < 1) {
    return null
  }

  // A suffix such as "if" is a keyword in some grammars. Parse a temporary member name
  // so the expression before the dot is still checked by the file's own parser.
  const synthetic = state.update({
    changes: { from: key.from, to: key.to, insert: neutralMember },
    filter: false
  }).state
  const end = key.from + neutralMember.length
  const tree = ensureSyntaxTree(synthetic, end, 15)
  const site = tree && memberAt(tree, synthetic.doc, dot, end)
  if (
    !site ||
    dot - site.receiver.from > MAX_EXPRESSION_LENGTH ||
    !inspectSourceSyntax(synthetic, site.receiver, undefined, language)
  ) {
    return null
  }
  const scope = scopeOf(site.node)
  if (!scope) {
    return null
  }
  return {
    ...scope,
    language,
    key,
    receiver: { from: site.receiver.from, to: dot },
    statement: expressionStatementRange(state, site.node, key, language)
  }
}
