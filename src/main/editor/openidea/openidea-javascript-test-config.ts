import { stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import type {
  JavaScriptSourceTestTarget,
  JavaScriptTestRunner
} from '../../../shared/editor/javascript-source-test-targets'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { escapeRegex } from '../../../shared/text/regex-escaping'
import { canonicalProjectPath } from './openidea-project-path'
import { exactVitestArgs } from './openidea-vitest-source-runner'
import type { RunConfig } from './openidea-run-configs'

type PackageManifest = {
  type?: 'module' | 'commonjs'
  scripts?: Record<string, unknown>
  dependencies?: Record<string, unknown>
  devDependencies?: Record<string, unknown>
  jest?: unknown
  bin?: string | Record<string, string>
  version?: string
}
type RunnerChoice = {
  runner: JavaScriptTestRunner
  cwd: string
  config?: string
  useTsx?: boolean
  packageDirectory?: string
  moduleType?: 'module' | 'commonjs'
}

async function readManifest(path: string): Promise<PackageManifest | null> {
  try {
    const { buffer } = await readNodeFileWithinLimit(path, 512 * 1024, { regularFileOnly: true })
    const manifest: PackageManifest = JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/u, ''))
    return manifest
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null
    }
    throw error
  }
}

function scriptRunner(cwd: string, value: unknown): RunnerChoice | null {
  if (typeof value !== 'string') {
    return null
  }
  const script = value.trim()
  if (/^(?:node|tsx)\s+--test$/u.test(script)) {
    return { runner: 'node-test', cwd, useTsx: script.startsWith('tsx') }
  }
  // The runner takes argv directly. A plain script can identify its config without executing npm lifecycle scripts.
  const command =
    /^(vitest|jest)(?:\s+run)?(?:\s+(?:--config(?:=|\s+)|-c\s+)(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s]+)))?$/u.exec(
      script
    )
  if (!command) {
    return null
  }
  return {
    runner: command[1] === 'vitest' ? 'vitest' : 'jest',
    cwd,
    config: command[2] ?? command[3] ?? command[4]
  }
}

function scriptFamily(value: unknown): JavaScriptTestRunner | undefined {
  if (typeof value === 'string') {
    const command = value.trim().split(/\s+/u, 1)[0]
    if (command === 'vitest' || command === 'jest') {
      return command
    }
    if ((command === 'node' || command === 'tsx') && /\s--test(?:\s|$)/u.test(value)) {
      return 'node-test'
    }
  }
  return undefined
}

function packageRunner(
  cwd: string,
  manifest: PackageManifest,
  preferred?: JavaScriptTestRunner
): RunnerChoice | null {
  const scripts = manifest.scripts ?? {}
  const standard = scriptRunner(cwd, scripts.test)
  if (standard && (!preferred || preferred === standard.runner)) {
    return standard
  }
  const standardFamily = scriptFamily(scripts.test)
  if (!standard && standardFamily && (!preferred || preferred === standardFamily)) {
    throw new Error(
      'The test script uses options that cannot be preserved for a single test. Open Run and Test to use it.'
    )
  }
  const choices = new Map<string, RunnerChoice>()
  for (const [name, script] of Object.entries(scripts)) {
    if (!(name.startsWith('test:') || name === 'vitest' || name === 'jest')) {
      continue
    }
    const choice = scriptRunner(cwd, script)
    if (choice && (!preferred || preferred === choice.runner)) {
      choices.set(JSON.stringify(choice), choice)
    }
  }
  if (choices.size > 1) {
    throw new Error(
      'More than one test configuration matches this file. Use Run and Test to choose one.'
    )
  }
  if (choices.size === 1) {
    return choices.values().next().value ?? null
  }
  const candidates = (['vitest', 'jest'] as const).filter(
    (runner) =>
      (!preferred || preferred === runner) &&
      (Object.hasOwn(manifest.dependencies ?? {}, runner) ||
        Object.hasOwn(manifest.devDependencies ?? {}, runner) ||
        (runner === 'jest' && !!manifest.jest))
  )
  if (candidates.length > 1) {
    throw new Error(
      'This package uses both Vitest and Jest. Import the test API from the runner that owns this file.'
    )
  }
  return candidates[0] ? { runner: candidates[0], cwd } : null
}

export async function selectJavaScriptTestRunner(
  root: string,
  path: string,
  preferred?: JavaScriptTestRunner
): Promise<RunnerChoice> {
  const fileDirectory = dirname(path)
  let packageDirectory: string | undefined
  let moduleType: RunnerChoice['moduleType']
  for (let cwd = fileDirectory; ; cwd = dirname(cwd)) {
    const manifest = await readManifest(join(cwd, 'package.json'))
    if (manifest) {
      if (packageDirectory === undefined) {
        packageDirectory = cwd
        moduleType = manifest.type
      }
      const selected = packageRunner(cwd, manifest, preferred)
      if (selected) {
        return { ...selected, packageDirectory, moduleType }
      }
    }
    if (relative(root, cwd) === '') {
      break
    }
  }
  if (preferred) {
    return { runner: preferred, cwd: packageDirectory ?? root }
  }
  throw new Error('No Vitest, Jest, or Node test runner was found for this file.')
}

async function runnerEntry(cwd: string, packageName: 'vitest' | 'jest' | 'tsx') {
  const locate = createRequire(join(cwd, 'package.json'))
  let manifestPath: string
  try {
    manifestPath = locate.resolve(`${packageName}/package.json`)
  } catch {
    throw new Error(
      `Install ${packageName} in the project on this workspace host to run the selected test.`
    )
  }
  const manifest = await readManifest(manifestPath)
  const bin = typeof manifest?.bin === 'string' ? manifest.bin : manifest?.bin?.[packageName]
  if (!bin) {
    throw new Error(`The installed ${packageName} package has no test entry point.`)
  }
  const path = await canonicalProjectPath(
    dirname(manifestPath),
    resolve(dirname(manifestPath), bin)
  )
  if (!(await stat(path)).isFile()) {
    throw new Error(`The installed ${packageName} test entry point is missing.`)
  }
  return { path, version: manifest?.version }
}

function exactTitle(...titles: string[]) {
  return `^(?:${titles.map(escapeRegex).join('|')})(?![\\s\\S])`
}

export async function javascriptTestConfig(
  root: string,
  path: string,
  target: JavaScriptSourceTestTarget,
  line: number,
  id: string
): Promise<RunConfig> {
  const choice = await selectJavaScriptTestRunner(root, path, target.runner)
  const { runner, cwd } = choice
  const config = choice.config
    ? await canonicalProjectPath(root, resolve(cwd, choice.config))
    : undefined
  let args: string[]
  if (runner === 'node-test') {
    args = [
      ...(choice.useTsx ? [(await runnerEntry(cwd, 'tsx')).path] : []),
      '--test',
      '--test-name-pattern',
      exactTitle(target.name),
      path
    ]
  } else {
    const cli = await runnerEntry(cwd, runner)
    if (runner === 'vitest') {
      if (!(Number.parseInt(cli.version ?? '', 10) >= 3)) {
        throw new Error(
          'Run from source requires Vitest 3 or later for exact file and line selection.'
        )
      }
      const entry = createRequire(cli.path).resolve('vitest/node')
      args = exactVitestArgs(
        entry,
        path.split(sep).join('/'),
        line,
        exactTitle(target.name, target.titles.join(' > ')),
        config
      )
    } else {
      args = [
        cli.path,
        ...(config ? ['--config', config] : []),
        '--watch=false',
        '--watchAll=false',
        '--runTestsByPath',
        path,
        '--testNamePattern',
        exactTitle(target.name)
      ]
    }
  }
  return {
    id,
    name: target.name,
    kind: 'node',
    command: 'node',
    cwd,
    args,
    env: {},
    detected: false,
    isTest: true
  }
}
