import { readdir } from 'node:fs/promises'
import { basename, relative, resolve, sep } from 'node:path'
import {
  findSourceTestTargets,
  SOURCE_TEST_MAX_LENGTH
} from '../../../shared/editor/source-test-targets'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { escapeRegex } from '../../../shared/text/regex-escaping'
import type { GoTestResult } from './openidea-go-test-events'
import { canonicalProjectPath } from './openidea-project-path'
import type { RunConfig } from './openidea-run-configs'

export type GoTestModule = { cwd: string; path: string }
export type GoTestSite = { cwd: string; name: string }
export type GoTestSubset = { packageName: string; tests: string[] }
export type GoFailureSelection = { module: GoTestModule; packages: GoTestSubset[] }
export type GoRerunStep = { config: RunConfig; expected: GoTestSubset }

export function isDetectedGoTest(config: RunConfig): boolean {
  return (
    config.isTest &&
    config.kind === 'go' &&
    config.detected === true &&
    typeof config.command === 'string' &&
    /^go(?:\.exe)?$/iu.test(basename(config.command)) &&
    config.args[0] === 'test'
  )
}

export function isGoSuite(config: RunConfig): boolean {
  return (
    isDetectedGoTest(config) &&
    /^go:test(?:$|:)/u.test(config.id) &&
    config.args.length === 2 &&
    config.args[1] === './...'
  )
}

export async function readGoTestModule(
  root: string,
  config: RunConfig
): Promise<GoTestModule | null> {
  if (!isGoSuite(config)) {
    return null
  }
  const cwd = await canonicalProjectPath(root, config.cwd ?? '.', true).catch(() => null)
  if (!cwd) {
    return null
  }
  const moduleFile = await canonicalProjectPath(root, resolve(cwd, 'go.mod')).catch(() => null)
  if (!moduleFile || relative(cwd, moduleFile) !== 'go.mod') {
    return null
  }
  const source = await readNodeFileWithinLimit(moduleFile, 256 * 1024, {
    regularFileOnly: true
  }).catch(() => null)
  const match = /^[\t ]*module[\t ]+(?:"([^"\\]+)"|([^\s"]+))[\t ]*(?:\/\/[^\n]*)?$/mu.exec(
    source?.buffer.toString('utf8').replace(/\r\n/g, '\n') ?? ''
  )
  const path = match?.[1] ?? match?.[2]
  return path && safeGoPackagePath(path) ? { cwd, path } : null
}

function safeGoPackagePath(path: string): boolean {
  return path
    .split('/')
    .every(
      (part) =>
        /^[a-zA-Z0-9_~+.-]+$/u.test(part) && part !== '.' && part !== '..' && !part.includes('...')
    )
}

function localPackagePath(module: GoTestModule, packageName: string): string | null {
  if (packageName === module.path) {
    return '.'
  }
  if (!packageName.startsWith(`${module.path}/`)) {
    return null
  }
  const path = packageName.slice(module.path.length + 1)
  return safeGoPackagePath(path) ? `./${path}` : null
}

function validTestName(name: string): boolean {
  return /^(?:Test|Example|Fuzz)[\p{L}\d_]*(?:\/|$)/u.test(name) && !/[\0\r\n]/u.test(name)
}

export function goTestRunPattern(names: readonly string[]): string {
  // Go splits unescaped / and | outside parentheses. A final impossible segment excludes descendants.
  return names
    .map(
      (name) =>
        `${name
          .split('/')
          .map((part) => `^${escapeRegex(part)}$`)
          .join('/')}/a^`
    )
    .join('|')
}

export function selectFailedGoTests(
  module: GoTestModule,
  cases: readonly GoTestResult[]
): GoFailureSelection | null {
  const sets = new Map<string, string[]>()
  let count = 0
  for (const test of cases) {
    if (test.status !== 'failed') {
      continue
    }
    if (++count > 100 || !localPackagePath(module, test.packageName) || !validTestName(test.name)) {
      return null
    }
    const tests = sets.get(test.packageName) ?? []
    tests.push(test.name)
    sets.set(test.packageName, tests)
  }
  const packages = Array.from(sets, ([packageName, tests]) => ({ packageName, tests }))
  return packages.length &&
    packages.length <= 24 &&
    packages.every(({ tests }) => goTestRunPattern(tests).length <= 12_000)
    ? { module, packages }
    : null
}

export async function configureGoFailureRun(
  config: RunConfig,
  root: string,
  selection: GoFailureSelection,
  id: string
): Promise<GoRerunStep[]> {
  const module = await readGoTestModule(root, config)
  if (
    !module ||
    module.path !== selection.module.path ||
    relative(module.cwd, selection.module.cwd)
  ) {
    throw new Error('The Go module changed. Run the suite again.')
  }
  return Promise.all(
    selection.packages.map(async (expected, index) => {
      const target = localPackagePath(module, expected.packageName)
      const cwd =
        target &&
        (await canonicalProjectPath(root, resolve(module.cwd, target), true).catch(() => null))
      if (!target || !cwd || relative(resolve(module.cwd, target), cwd)) {
        throw new Error('A selected Go package changed location. Run the suite again.')
      }
      return {
        config: {
          ...config,
          id: `${id}:${index}`,
          cwd: module.cwd,
          args: ['test', '-count=1', '-run', goTestRunPattern(expected.tests), target]
        },
        expected
      }
    })
  )
}

export function goTestSite(module: GoTestModule, test: GoTestResult): GoTestSite | null {
  const target = localPackagePath(module, test.packageName)
  return target ? { cwd: resolve(module.cwd, target), name: test.name.split('/')[0] } : null
}

export async function findGoTestLogLocation(root: string, cwd: string, detail: string) {
  const locations = detail.matchAll(/^[\t ]+([^\\/\r\n:]+\.go):([1-9]\d{0,6}):/gmu)
  for (const [, file, line] of locations) {
    const path = await canonicalProjectPath(root, resolve(cwd, file)).catch(() => null)
    if (path) {
      return {
        relativePath: relative(root, path).split(sep).join('/'),
        line: Number(line),
        column: 1
      }
    }
  }
  return null
}

export async function findGoTestDeclaration(root: string, cwd: string, name: string) {
  if (!name.startsWith('Test')) {
    return null
  }
  const local = await readdir(cwd, { withFileTypes: true })
  const files = local.filter((entry) => entry.isFile() && entry.name.endsWith('_test.go'))
  if (files.length > 256) {
    return null
  }
  let location: { relativePath: string; line: number; column: number } | null = null
  let remaining = 2 * 1024 * 1024
  for (const file of files) {
    const path = await canonicalProjectPath(root, resolve(cwd, file.name)).catch(() => null)
    const source =
      path &&
      (await readNodeFileWithinLimit(path, Math.min(remaining, SOURCE_TEST_MAX_LENGTH), {
        regularFileOnly: true
      }).catch(() => null))
    if (!source || !path) {
      return null
    }
    remaining -= source.buffer.length
    const text = source.buffer.toString('utf8')
    const tests = findSourceTestTargets('go', text).filter((test) => test.name === name)
    if (!tests.length) {
      continue
    }
    if (location || tests.length > 1) {
      return null
    }
    location = {
      relativePath: relative(root, path).split(sep).join('/'),
      line: text.slice(0, tests[0].from).split('\n').length,
      column: 1
    }
  }
  return location
}
