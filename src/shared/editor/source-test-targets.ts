import { goLanguage } from '@codemirror/lang-go'
import { pythonLanguage } from '@codemirror/lang-python'
import {
  findJavaScriptSourceTestTargets,
  javascriptSourceTestLanguage,
  type JavaScriptSourceTestLanguage,
  type JavaScriptSourceTestTarget
} from './javascript-source-test-targets'
type SyntaxNode = ReturnType<typeof pythonLanguage.parser.parse>['topNode']

export const SOURCE_TEST_MAX_LENGTH = 256 * 1024
export type SourceTestLanguage = 'go' | 'pytest' | JavaScriptSourceTestLanguage
export type SourceTestTarget =
  | { from: number; to: number; name: string }
  | JavaScriptSourceTestTarget

export function sourceTestLanguage(path: string): SourceTestLanguage | null {
  const name = path.split(/[\\/]/).at(-1) ?? ''
  if (!name.startsWith('.') && !name.startsWith('_') && name.endsWith('_test.go')) {
    return 'go'
  }
  return /^(?:test_.*|.*_test)\.py$/u.test(name) ? 'pytest' : javascriptSourceTestLanguage(path)
}

function goTargets(source: string, root: SyntaxNode): SourceTestTarget[] {
  const targets: SourceTestTarget[] = []
  const testingNames = new Set<string>()
  for (const declaration of root.getChildren('ImportDecl')) {
    const specs = (declaration.getChild('SpecList') ?? declaration).getChildren('ImportSpec')
    for (const spec of specs) {
      const module = spec.getChild('String')
      if (module && ['"testing"', '`testing`'].includes(source.slice(module.from, module.to))) {
        const alias = spec.getChild('DefName')
        testingNames.add(
          alias ? source.slice(alias.from, alias.to) : spec.getChild('.') ? '' : 'testing'
        )
      }
    }
  }
  for (const declaration of root.getChildren('FunctionDecl')) {
    const nameNode = declaration.getChild('DefName')
    const parameters = declaration.getChild('Parameters')
    const values = parameters?.getChildren('Parameter')
    const parameter = values?.[0]
    const pointer = parameter?.getChild('PointerType')
    const qualifiedType = pointer?.getChild('QualifiedType')
    const alias = qualifiedType?.getChild('VariableName')
    const type = (qualifiedType ?? pointer)?.getChild('TypeName')
    if (
      !nameNode ||
      parameters?.nextSibling?.name !== 'Block' ||
      values?.length !== 1 ||
      !parameter ||
      parameter.getChildren('DefName').length > 1 ||
      !type ||
      source.slice(type.from, type.to) !== 'T' ||
      !testingNames.has(alias ? source.slice(alias.from, alias.to) : '')
    ) {
      continue
    }
    const name = source.slice(nameNode.from, nameNode.to)
    if (name.startsWith('Test') && !/^\p{Ll}/u.test(name.slice(4))) {
      targets.push({ from: declaration.from, to: declaration.to, name })
    }
  }
  return targets
}

function collectPytestTargets(
  container: SyntaxNode,
  source: string,
  targets: SourceTestTarget[],
  prefix: string
): void {
  for (let child = container.firstChild; child; child = child.nextSibling) {
    const declaration = child.name === 'DecoratedStatement' ? child.lastChild : child
    if (
      !declaration ||
      (declaration.name !== 'FunctionDefinition' && declaration.name !== 'ClassDefinition')
    ) {
      continue
    }
    const nameNode = declaration.getChild('VariableName')
    if (!nameNode) {
      continue
    }
    const name = source.slice(nameNode.from, nameNode.to)
    if (declaration.name === 'FunctionDefinition') {
      if (name.startsWith('test_')) {
        targets.push({ from: declaration.from, to: declaration.to, name: `${prefix}${name}` })
      }
      continue
    }
    const body = declaration.getChild('Body')
    if (name.startsWith('Test') && body) {
      collectPytestTargets(body, source, targets, `${prefix}${name}::`)
    }
  }
}

export function findSourceTestTargets(
  language: SourceTestLanguage,
  source: string,
  tree?: SyntaxNode
): SourceTestTarget[] {
  if (source.length > SOURCE_TEST_MAX_LENGTH) {
    return []
  }
  if (language === 'go') {
    return goTargets(source, tree ?? goLanguage.parser.parse(source).topNode)
  }
  if (language !== 'pytest') {
    return findJavaScriptSourceTestTargets(language, source, tree)
  }
  const targets: SourceTestTarget[] = []
  collectPytestTargets(tree ?? pythonLanguage.parser.parse(source).topNode, source, targets, '')
  const names = new Map<string, number>()
  for (const { name } of targets) {
    names.set(name, (names.get(name) ?? 0) + 1)
  }
  return targets.filter(({ name }) => names.get(name) === 1)
}
