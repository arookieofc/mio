import { goLanguage } from '@codemirror/lang-go'
import { dirname, posix, relative, sep } from 'node:path'
import type { TestCounterpartName } from '../../../shared/editor/test-counterpart-names'
import type { JavaScriptTestRunner } from '../../../shared/editor/javascript-source-test-targets'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { SOURCE_TEST_MAX_LENGTH } from '../../../shared/editor/source-test-targets'
import { selectJavaScriptTestRunner } from './openidea-javascript-test-config'
import { loadRunConfigs } from './openidea-run-configs'
import { closestTestConfig } from './openidea-source-test-config'
import type { startOpenIdeaServer } from './openidea-server'

export type TestProjectRoot = { path: string; kind: string }

function sharedSegments(a: string, b: string): number {
  const source = a.split('/')
  const target = b.split('/')
  let count = 0
  while (count < source.length && count < target.length && source[count] === target[count]) {
    count++
  }
  return count
}

export function mirroredTestDirectory(
  source: string,
  sourceScope: TestProjectRoot | undefined,
  roots: readonly TestProjectRoot[],
  runnerDirectory: string
): string {
  const adjacent = posix.dirname(source)
  if (sourceScope?.kind !== 'source') {
    return adjacent
  }
  const runnersRoot = runnerDirectory ? `${runnerDirectory}/` : ''
  if (
    runnerDirectory &&
    !sourceScope.path.startsWith(runnersRoot) &&
    sourceScope.path !== runnerDirectory
  ) {
    return adjacent
  }
  let best: TestProjectRoot | undefined
  let bestScore = -1
  let tied = false
  for (const test of roots) {
    if (
      test.kind !== 'test' ||
      (runnerDirectory && test.path !== runnerDirectory && !test.path.startsWith(runnersRoot))
    ) {
      continue
    }
    const score = sharedSegments(sourceScope.path, test.path)
    if (score > bestScore) {
      best = test
      bestScore = score
      tied = false
    } else if (score === bestScore && test.path !== best?.path) {
      tied = true
    }
  }
  if (!best || tied) {
    return adjacent
  }
  const packageDirectory = sourceScope.path ? posix.relative(sourceScope.path, adjacent) : adjacent
  return posix.join(best.path, packageDirectory)
}

function goScaffold(source: string, stem: string): string | null {
  const name = goLanguage.parser
    .parse(source)
    .topNode.getChild('PackageClause')
    ?.getChild('DefName')
  const pkg = name && source.slice(name.from, name.to)
  if (!pkg || !/^[\p{L}_][\p{L}\p{Nd}_]*$/u.test(pkg) || pkg === '_') {
    return null
  }
  const subject = stem
    .split(/[^\p{L}\p{Nd}]+/u)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
  const testName = /^\p{Ll}/u.test(subject) ? `Test_${subject}` : `Test${subject || 'Behavior'}`
  return `package ${pkg}\n\nimport "testing"\n\nfunc ${testName}(t *testing.T) {\n\tt.Skip("Add test assertions")\n}\n`
}

function jsScaffold(
  name: TestCounterpartName,
  runner: JavaScriptTestRunner,
  moduleType: 'module' | 'commonjs' | undefined
): string | null {
  const title = JSON.stringify(name.stem)
  const commonjs =
    /^c[jt]s$/u.test(name.extension) ||
    (runner !== 'vitest' && !/^m[jt]s$/u.test(name.extension) && moduleType !== 'module')
  if (runner === 'vitest' && commonjs) {
    return null
  }
  const module =
    runner === 'jest' ? '@jest/globals' : runner === 'node-test' ? 'node:test' : 'vitest'
  const binding = commonjs
    ? `const { test } = require('${module}')`
    : `import { test } from '${module}'`
  return `${binding}\n\ntest.todo(${title})\n`
}

export async function testScaffold(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  file: string,
  name: TestCounterpartName
): Promise<{ content: string; runnerDirectory: string } | null> {
  if (name.family === 'javascript') {
    const choice = await selectJavaScriptTestRunner(root, file).catch(() => null)
    const content = choice && jsScaffold(name, choice.runner, choice.moduleType)
    return choice && content
      ? {
          content,
          runnerDirectory: relative(root, choice.packageDirectory ?? choice.cwd)
            .split(sep)
            .join('/')
        }
      : null
  }
  if (name.family !== 'go' && name.family !== 'python') {
    return null
  }
  const configs = await loadRunConfigs(server)
  const runner = await closestTestConfig(
    root,
    file,
    name.family === 'go' ? 'go' : 'pytest',
    configs.map(({ config }) => config)
  )
  if (!runner) {
    return null
  }
  if (name.family === 'go') {
    const { buffer } = await readNodeFileWithinLimit(file, SOURCE_TEST_MAX_LENGTH, {
      regularFileOnly: true
    })
    const content = goScaffold(buffer.toString('utf8'), name.stem)
    return content
      ? { content, runnerDirectory: relative(root, dirname(file)).split(sep).join('/') }
      : null
  }
  const subject = name.stem.replace(/[^a-zA-Z0-9_]+/gu, '_')
  return {
    content: `import pytest\n\n\ndef test_${subject}():\n    pytest.skip("Add test assertions")\n`,
    runnerDirectory: relative(root, runner.cwd).split(sep).join('/')
  }
}
