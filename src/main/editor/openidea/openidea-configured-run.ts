import type { ProjectTestCase } from '../../../shared/rpc-contract/editor/openidea-run'
import { GoTestEvents, type GoTestResult } from './openidea-go-test-events'
import {
  goTestSite,
  isDetectedGoTest,
  selectFailedGoTests,
  type GoTestSite,
  type GoTestSubset
} from './openidea-go-test-run'
import { instrumentPytestRun, type PytestTestSource } from './openidea-pytest-run'
import type { FailedTestRun, RunConfiguration } from './openidea-run-configuration'
import type { RunConfig } from './openidea-run-configs'
import type { RunOutput } from './openidea-run-process'
import { readRunReports } from './openidea-run-reports'
import type { startOpenIdeaServer } from './openidea-server'

export type RunTestSource = ({ kind: 'pytest' } & PytestTestSource) | ({ kind: 'go' } & GoTestSite)

type CompletedRun = {
  code: number | null
  tests: ProjectTestCase[]
  sources: (RunTestSource | null)[]
  failures?: FailedTestRun
}
type Context = {
  server: ReturnType<typeof startOpenIdeaServer>
  root: string
  sinceMs: number
  execute: (config: RunConfig, output?: RunOutput) => Promise<{ id: number; code: number | null }>
  append: (text: string) => void
  collecting: () => void
}

function goRerunMatched(cases: readonly GoTestResult[], expected: GoTestSubset): boolean {
  const names = new Set(
    cases.filter((test) => test.packageName === expected.packageName).map((test) => test.name)
  )
  return (
    expected.tests.every((name) => names.has(name)) &&
    cases.every(
      (test) =>
        test.packageName === expected.packageName &&
        expected.tests.some((name) => name === test.name || name.startsWith(`${test.name}/`))
    )
  )
}

async function executeGoTests(
  { steps, origin }: RunConfiguration,
  context: Context
): Promise<CompletedRun> {
  let code: number | null = 0
  let complete = true
  const results: GoTestResult[] = []
  let bufferRemaining = 4 * 1024 * 1024
  for (const { config, expected } of steps) {
    const events = new GoTestEvents(context.append)
    const result = await context.execute(
      { ...config, args: ['test', '-json', ...config.args.slice(1)] },
      (text, kind) => (kind === 'stdout' ? events.feed(text) : context.append(text))
    )
    const run = events.finish(result.code)
    code = code === 0 ? result.code : code
    complete &&= run.complete
    if (expected && (run.complete || result.code === 0) && !goRerunMatched(run.cases, expected)) {
      throw new Error('A selected Go test changed or no longer runs. Run the suite again.')
    }
    const room = 4000 - results.length
    complete &&= run.cases.length <= room
    for (const test of run.cases.slice(0, room)) {
      const detail = test.detail.slice(0, bufferRemaining)
      bufferRemaining -= detail.length
      results.push({ ...test, detail })
    }
    if (result.code === null) {
      break
    }
  }
  context.collecting()
  const module = origin?.kind === 'go' ? origin.module : null
  // Keep failure output when multiple packages produce large results.
  let remainingDetail = 2 * 1024 * 1024
  const tests: ProjectTestCase[] = []
  const sources: CompletedRun['sources'] = []
  for (const test of results.toSorted(
    (a, b) => Number(b.status === 'failed') - Number(a.status === 'failed')
  )) {
    const site = module && goTestSite(module, test)
    const detail = test.detail.slice(0, remainingDetail)
    remainingDetail -= detail.length
    tests.push({
      index: tests.length,
      name: (test.name || test.packageName).slice(0, 512),
      className: test.name ? test.packageName.slice(0, 512) : '',
      status: test.status,
      durationMs: test.durationMs,
      detail,
      ...(site?.name.startsWith('Test') && { hasSource: true })
    })
    sources.push(site ? { kind: 'go', ...site } : null)
  }
  const selection = complete && code === 1 && module ? selectFailedGoTests(module, results) : null
  return {
    code,
    tests,
    sources,
    failures:
      selection && origin?.kind === 'go' ? { kind: 'go', base: origin.base, selection } : undefined
  }
}

export async function executeConfiguredRun(
  plan: RunConfiguration,
  context: Context
): Promise<CompletedRun> {
  const [{ config }] = plan.steps
  if (isDetectedGoTest(config)) {
    return executeGoTests(plan, context)
  }
  const pytest = await instrumentPytestRun(config, context.root).catch(() => null)
  try {
    const { id, code } = await context.execute(pytest?.config ?? config)
    context.collecting()
    if (!config.isTest) {
      return { code, tests: [], sources: [] }
    }
    const report = await pytest?.read(code).catch(() => null)
    return {
      code,
      tests: report?.tests.length
        ? report.tests
        : await readRunReports(context.server, id, context.sinceMs),
      sources:
        report?.sources.map((source) => (source ? { kind: 'pytest', ...source } : null)) ?? [],
      failures:
        plan.origin?.kind === 'pytest' && report?.failures
          ? { kind: 'pytest', base: plan.origin.base, selection: report.failures }
          : undefined
    }
  } finally {
    await pytest?.dispose()
  }
}
