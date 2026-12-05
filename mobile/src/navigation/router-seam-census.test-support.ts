import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript-api'

export function parse(root: string, name: string): ts.SourceFile {
  return ts.createSourceFile(
    name,
    readFileSync(join(root, name), 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    name.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
}

export function callsRouteHandoff(source: ts.SourceFile): boolean {
  let found = false
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'useRouteHandoff'
    ) {
      found = true
    }
    ts.forEachChild(node, visit)
  }
  ts.forEachChild(source, visit)
  return found
}
