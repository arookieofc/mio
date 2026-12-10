import {
  javascriptLanguage,
  jsxLanguage,
  tsxLanguage,
  typescriptLanguage
} from '@codemirror/lang-javascript'

type SyntaxNode = ReturnType<typeof javascriptLanguage.parser.parse>['topNode']
const languages = {
  javascript: javascriptLanguage,
  jsx: jsxLanguage,
  typescript: typescriptLanguage,
  tsx: tsxLanguage
}
export type JavaScriptSourceTestLanguage = keyof typeof languages
export type JavaScriptTestRunner = 'vitest' | 'jest' | 'node-test'
export type JavaScriptSourceTestTarget = {
  from: number
  to: number
  name: string
  titles: string[]
  runner?: JavaScriptTestRunner
}

type TestBinding = {
  role: 'suite' | 'test' | 'namespace'
  runner?: JavaScriptTestRunner
  defaultTest?: boolean
}
const exportedRoles = new Map<string, TestBinding['role']>([
  ['describe', 'suite'],
  ['suite', 'suite'],
  ['test', 'test'],
  ['it', 'test']
])
const testModifiers = new Set(['only', 'concurrent', 'sequential', 'fails'])

export function javascriptSourceTestLanguage(path: string): JavaScriptSourceTestLanguage | null {
  const parts = path.split(/[\\/]/u)
  const file = parts.at(-1) ?? ''
  if (
    !/(?:\.(?:test|spec)\.|^(?:test|spec)[.-])/u.test(file) &&
    !parts.slice(0, -1).some((dir) => ['__tests__', 'test', 'tests'].includes(dir))
  ) {
    return null
  }
  if (file.endsWith('.tsx')) {
    return 'tsx'
  }
  if (file.endsWith('.jsx')) {
    return 'jsx'
  }
  if (/\.[cm]?ts$/u.test(file)) {
    return 'typescript'
  }
  return /\.[cm]?js$/u.test(file) ? 'javascript' : null
}

function staticTitle(node: SyntaxNode, text: string): string | null {
  if (node.name !== 'String' && node.name !== 'TemplateString') {
    return null
  }
  const token = text.slice(node.from, node.to)
  if (node.name === 'TemplateString' && token.includes('${')) {
    return null
  }
  const quote = token[0]
  if (token.length <= 2 || token.at(-1) !== quote) {
    return null
  }
  const unquoted = token
    .slice(1, -1)
    .replace(/\\(u\{[a-fA-F\d]{1,6}\}|u[a-fA-F\d]{4}|x[a-fA-F\d]{2}|.)/gsu, (_, escape: string) => {
      if (escape.length === 1) {
        return ['\\', "'", '"', '`'].includes(escape) ? escape : '\0'
      }
      const raw = escape.startsWith('u{') ? escape.slice(2, -1) : escape.slice(1)
      const point = Number.parseInt(raw, 16)
      return point <= 0x10ffff ? String.fromCodePoint(point) : '\0'
    })
  return !unquoted || /[\0\r\n]/u.test(unquoted) ? null : unquoted
}

function framework(module: string | null): JavaScriptTestRunner | undefined {
  if (!module) {
    return undefined
  }
  switch (module) {
    case 'vitest':
      return 'vitest'
    case '@jest/globals':
      return 'jest'
    case 'node:test':
      return 'node-test'
    default:
      return undefined
  }
}

function importBindings(
  statement: SyntaxNode,
  text: string,
  bindings: Map<string, TestBinding | null>
) {
  const module = statement.getChild('String')
  const runner =
    module && !statement.getChild('type') ? framework(staticTitle(module, text)) : undefined
  const wholeImport = statement.getChild('VariableDefinition')
  if (wholeImport) {
    const namespace = !!statement.getChild('Star')
    bindings.set(
      text.slice(wholeImport.from, wholeImport.to),
      runner && (namespace || runner === 'node-test')
        ? { runner, role: 'namespace', defaultTest: !namespace }
        : null
    )
  }
  const group = statement.getChild('ImportGroup')
  for (const local of group?.getChildren('VariableDefinition') ?? []) {
    const symbol = local.prevSibling?.name === 'as' ? local.prevSibling.prevSibling : local
    const role =
      symbol && symbol.prevSibling?.name !== 'type'
        ? exportedRoles.get(text.slice(symbol.from, symbol.to))
        : undefined
    bindings.set(text.slice(local.from, local.to), runner && role ? { role, runner } : null)
  }
}

function declarationBindings(
  statement: SyntaxNode,
  text: string,
  bindings: Map<string, TestBinding | null>
) {
  const rhs = statement.name === 'VariableDeclaration' ? statement.getChild('CallExpression') : null
  const module = rhs?.getChild('ArgList')?.getChild('String')
  const runner =
    module && rhs?.firstChild && text.slice(rhs.firstChild.from, rhs.firstChild.to) === 'require'
      ? framework(staticTitle(module, text))
      : undefined
  const variables = statement.getChildren('VariableDefinition')
  for (const variable of variables) {
    bindings.set(
      text.slice(variable.from, variable.to),
      runner && variables.length === 1 && variable.nextSibling?.nextSibling?.from === rhs?.from
        ? { role: 'namespace', runner, defaultTest: runner === 'node-test' }
        : null
    )
  }
  for (const property of statement.getChild('ObjectPattern')?.getChildren('PatternProperty') ??
    []) {
    const local = property.getChild('VariableDefinition')
    if (local) {
      const exported = property.getChild('PropertyName') ?? local
      const role = exportedRoles.get(text.slice(exported.from, exported.to))
      bindings.set(text.slice(local.from, local.to), runner && role ? { role, runner } : null)
    }
  }
}

function readTestBinding(
  node: SyntaxNode,
  text: string,
  bindings: ReadonlyMap<string, TestBinding | null>
): TestBinding | null | undefined {
  if (node.name === 'VariableName') {
    const name = text.slice(node.from, node.to)
    const binding = bindings.get(name)
    if (binding !== undefined) {
      return binding
    }
    const role = exportedRoles.get(name)
    return role ? { role } : null
  }
  const object = node.name === 'MemberExpression' && node.firstChild
  const property = node.getChild('PropertyName')
  if (!object || !property || !node.getChild('.')) {
    return null
  }
  const member = text.slice(property.from, property.to)
  const binding = readTestBinding(object, text, bindings)
  if (binding?.role === 'namespace') {
    const role = exportedRoles.get(member)
    if (role) {
      return { role, runner: binding.runner }
    }
  }
  return testModifiers.has(member) ? binding : null
}

function collect(
  container: SyntaxNode,
  text: string,
  inherited: ReadonlyMap<string, TestBinding | null>,
  titles: string[],
  targets: JavaScriptSourceTestTarget[],
  names: Map<string, number>,
  runner?: JavaScriptTestRunner
) {
  const bindings = new Map(inherited)
  for (let node = container.firstChild; node; node = node.nextSibling) {
    if (node.name === 'ImportDeclaration') {
      importBindings(node, text, bindings)
    } else if (
      ['VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration'].includes(node.name)
    ) {
      declarationBindings(node, text, bindings)
    }
  }
  for (const statement of container.getChildren('ExpressionStatement')) {
    const call = statement.firstChild
    const callee = call?.firstChild
    const args = call?.getChild('ArgList')
    if (call?.name !== 'CallExpression' || !callee || !args) {
      continue
    }
    const binding = readTestBinding(callee, text, bindings)
    const first = args.firstChild?.nextSibling
    const title = first && staticTitle(first, text)
    const callback = args.getChild('ArrowFunction') ?? args.getChild('FunctionExpression')
    if (
      !binding ||
      !title ||
      !callback ||
      (runner && binding.runner && runner !== binding.runner)
    ) {
      continue
    }
    const path = [...titles, title]
    const name = path.join(' ')
    if (name.length > 512) {
      continue
    }
    names.set(name, (names.get(name) ?? 0) + 1)
    const framework = binding.runner ?? runner
    if (binding.role === 'suite') {
      const body = callback.getChild('Block')
      if (body) {
        collect(body, text, bindings, path, targets, names, framework)
      }
    } else if (binding.role === 'test' || binding.defaultTest) {
      targets.push({ from: call.from, to: call.to, name, titles: path, runner: framework })
    }
  }
}

export function findJavaScriptSourceTestTargets(
  language: JavaScriptSourceTestLanguage,
  text: string,
  tree?: SyntaxNode
): JavaScriptSourceTestTarget[] {
  const targets: JavaScriptSourceTestTarget[] = []
  const names = new Map<string, number>()
  collect(
    tree ?? languages[language].parser.parse(text).topNode,
    text,
    new Map(),
    [],
    targets,
    names
  )
  return targets.filter(({ name }) => names.get(name) === 1)
}
