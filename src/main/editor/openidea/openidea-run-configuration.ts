import type { ProjectCoverageImport } from '../../../shared/rpc-contract/editor/openidea-coverage'
import type {
  OpenIdeaRunOperation,
  OpenIdeaSourceTest,
  ProjectRunConfig
} from '../../../shared/rpc-contract/editor/openidea-run'
import {
  configurePytestFailureRun,
  isDetectedPytest,
  type PytestFailureSelection
} from './openidea-pytest-run'
import { loadRunConfigs, type RunConfig } from './openidea-run-configs'
import type { startOpenIdeaServer } from './openidea-server'
import { loadSourceTestConfig } from './openidea-source-test-config'
import {
  configureGoFailureRun,
  readGoTestModule,
  type GoFailureSelection,
  type GoTestModule,
  type GoTestSubset
} from './openidea-go-test-run'

export type TestRunOrigin =
  | { kind: 'pytest'; base: ProjectRunConfig }
  | { kind: 'go'; base: ProjectRunConfig; module: GoTestModule }
export type FailedTestRun =
  | { kind: 'pytest'; base: ProjectRunConfig; selection: PytestFailureSelection }
  | { kind: 'go'; base: ProjectRunConfig; selection: GoFailureSelection }
export type ProjectRunStart = Extract<OpenIdeaRunOperation, { kind: 'start' }> & {
  sourceTest?: OpenIdeaSourceTest
  withCoverage?: boolean
  coverageImport?: ProjectCoverageImport
  testRerun?: { previousHandle: string; plan: FailedTestRun }
}
export type RunConfiguration = {
  steps: { config: RunConfig; expected?: GoTestSubset }[]
  origin?: TestRunOrigin
}

export async function resolveRunConfiguration(
  server: ReturnType<typeof startOpenIdeaServer>,
  root: string,
  start: ProjectRunStart
): Promise<RunConfiguration> {
  if (start.sourceTest) {
    const trust = await server.invoke<{ trusted: boolean }>('project_trust_status', { path: root })
    if (!trust.trusted) {
      throw new Error('Trust this workspace to run tests')
    }
    const { config, origin } = await loadSourceTestConfig(
      server,
      root,
      start.sourceTest,
      start.configId
    )
    return { steps: [{ config }], origin }
  }
  const plan = start.testRerun?.plan
  const item = (await loadRunConfigs(server)).find(
    ({ summary }) =>
      summary.id === (plan?.base.id ?? start.configId) &&
      summary.revision === (plan?.base.revision ?? start.revision)
  )
  if (!item) {
    throw new Error('Run configuration changed. Refresh the configuration list.')
  }
  const { config, summary } = item
  if (plan?.kind === 'pytest') {
    return {
      steps: [
        { config: await configurePytestFailureRun(config, root, plan.selection, start.configId) }
      ],
      origin: { kind: 'pytest', base: summary }
    }
  }
  if (plan?.kind === 'go') {
    return {
      steps: await configureGoFailureRun(config, root, plan.selection, start.configId),
      origin: { kind: 'go', base: summary, module: plan.selection.module }
    }
  }
  const module = await readGoTestModule(root, config)
  return {
    steps: [{ config }],
    origin: module
      ? { kind: 'go', base: summary, module }
      : isDetectedPytest(config) && !config.args.length
        ? { kind: 'pytest', base: summary }
        : undefined
  }
}
