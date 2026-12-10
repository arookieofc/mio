import type { EditorState } from '@codemirror/state'
import type { SourceSyntaxNode as Node } from './source-syntax-inspection'
import type { SurroundLanguage } from './surround-code-targets'

export type UnwrapBranchKind =
  | 'if'
  | 'elseif'
  | 'else'
  | 'loop'
  | 'try'
  | 'catch'
  | 'except'
  | 'finally'
  | 'block'
export type UnwrapBranch = {
  kind: UnwrapBranchKind
  body: Node
  header: Node
  headerFrom: number
}

const ifNode = /^(?:IfStatement|IfExpression)$/
const loopNode =
  /^(?:WhileStatement|WhileExpression|ForStatement|EnhancedForStatement|ForRangeLoop|ForExpression|LoopExpression|DoStatement)$/
const clauses: Record<string, UnwrapBranchKind | undefined> = {
  elif: 'elseif',
  else: 'else',
  except: 'except',
  finally: 'finally',
  CatchClause: 'catch',
  FinallyClause: 'finally'
}

export function isBracedBlock(node: Node): boolean {
  return (
    (node.name === 'Block' || node.name === 'CompoundStatement') && node.firstChild?.name === '{'
  )
}

function isBody(node: Node): boolean {
  return node.name === 'Body' || isBracedBlock(node) || node.name.endsWith('Statement')
}

export function unwrapBranches(node: Node, nestedIf = false): UnwrapBranch[] {
  let kind: UnwrapBranchKind
  if (ifNode.test(node.name)) {
    kind = nestedIf ? 'elseif' : 'if'
  } else if (loopNode.test(node.name)) {
    kind = 'loop'
  } else if (node.name === 'TryStatement') {
    kind = 'try'
  } else if (isBracedBlock(node)) {
    return [{ kind: 'block', body: node, header: node, headerFrom: node.from }]
  } else {
    return []
  }

  const branches: UnwrapBranch[] = []
  let headerFrom = node.from
  for (let child = node.firstChild; child; child = child.nextSibling) {
    const nextKind = clauses[child.name]
    if (nextKind) {
      kind = nextKind
      headerFrom = child.from
      if (kind === 'catch' || child.name === 'FinallyClause') {
        const body = child.lastChild
        if (body && isBody(body)) {
          branches.push({ kind, body, header: child, headerFrom })
        }
      }
    } else if (kind === 'else' && ifNode.test(child.name)) {
      branches.push(...unwrapBranches(child, true))
    } else if (isBody(child)) {
      branches.push({ kind, body: child, header: node, headerFrom })
    }
  }
  return branches
}

const bindingNode = /^(?:VariableDefinition|DefName|BoundIdentifier|Definition)$/
const cppBinding = /^(?:Declaration|ParameterDeclaration|ForRangeLoop)$/
const jump =
  /^(?:BreakStatement|ContinueStatement|BreakExpression|ContinueExpression|break|continue)$/

function cppHeaderBinding(node: Node, header: Node): boolean {
  if (node.name !== 'Identifier') {
    return false
  }
  for (
    let parent = node.parent;
    parent && parent.from >= header.from && parent.to <= header.to;
    parent = parent.parent
  ) {
    if (cppBinding.test(parent.name)) {
      return true
    }
  }
  return false
}

function introducedNames(
  state: EditorState,
  branch: UnwrapBranch,
  lang: SurroundLanguage
): Set<string> {
  const { header, body, kind } = branch
  const headerFrom = kind === 'else' ? header.from : branch.headerFrom
  const names = new Set<string>()
  const inFrom = lang === 'python' && kind === 'loop' ? header.getChild('in')?.from : undefined
  let afterAs = false
  header.cursor().iterate((node): boolean | void => {
    if (
      node.from >= body.from ||
      node.to <= headerFrom ||
      (node.from > header.from && node.to <= body.from && isBody(node.node))
    ) {
      return false
    }
    if (lang === 'python' && node.name === 'as') {
      afterAs = true
    }
    if (
      bindingNode.test(node.name) ||
      (lang === 'python' &&
        node.name === 'VariableName' &&
        (afterAs || (inFrom !== undefined && node.to <= inFrom))) ||
      (lang === 'cpp' && cppHeaderBinding(node.node, header))
    ) {
      names.add(state.sliceDoc(node.from, node.to))
    }
    return undefined
  })
  return names
}

export function canKeepUnwrapBranch(
  state: EditorState,
  branch: UnwrapBranch,
  lang: SurroundLanguage
): boolean {
  const { kind, body } = branch
  const names = introducedNames(state, branch, lang)
  if (names.size) {
    const identifiers = state
      .sliceDoc(body.from, body.to)
      .matchAll(/[$_\p{ID_Start}][$_\p{ID_Continue}]*/gu)
    for (const [name] of identifiers) {
      if (names.has(name)) {
        return false
      }
    }
  }
  let safe = true
  body.cursor().iterate((node): boolean | void => {
    if (
      (kind === 'loop' && jump.test(node.name)) ||
      ((kind === 'except' || kind === 'catch') &&
        /^(?:RaiseStatement|ThrowStatement)$/.test(node.name) &&
        /^(?:raise|throw)\s*;?$/.test(state.sliceDoc(node.from, node.to).trim()))
    ) {
      safe = false
      return false
    }
    return undefined
  })
  return safe
}
