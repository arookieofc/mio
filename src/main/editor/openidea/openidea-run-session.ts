import { canonicalProjectPath } from './openidea-project-path'
import { resolve } from 'node:path'
import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type {
  OpenIdeaRunOperation,
  OpenIdeaSourceTest,
  ProjectRunSnapshot,
  ProjectRunSummary,
  ProjectTestCase
} from '../../../shared/rpc-contract/editor/openidea-run'
import { acquireOpenIdeaProject } from './openidea-project'
import { readRunReports, runTestSource } from './openidea-run-reports'
import { loadRunConfigs, type RunConfig } from './openidea-run-configs'
import { loadSourceTestConfig } from './openidea-source-test-config'
import { OpenIdeaRunProcess, type RunOutput } from './openidea-run-process'
import { TaskProblems } from './openidea-task-problems'
import { runTaskGraph } from './openidea-run-task-graph'
import { readWorkspaceTasks, type TaskPlan } from './openidea-task-plan'

export type RunOwner = { caller: string; root: string; worktreeId: string }
type Start = Extract<OpenIdeaRunOperation, { kind: 'start' }> & {
  sourceTest?: OpenIdeaSourceTest
}
type Project = Awaited<ReturnType<typeof acquireOpenIdeaProject>>
const OUTPUT_LIMIT = 64 * 1024

export class ProjectRun {
  name: string
  state: ProjectRunSummary['state'] = 'starting'
  readonly problems = new TaskProblems()
  private watcherReady = false
  get debugReady() {
    return this.state === 'running' && this.watcherReady
  }
  private output = ''
  private outputLength = 0
  private stopping = false
  private failedDependency = false
  private omitted = false
  private exitCode: number | null = null
  private error = ''
  private tests: ProjectTestCase[] = []
  private failures = 0
  private processes = new Set<OpenIdeaRunProcess>()
  private readonly sinceMs = Date.now()
  private cwd: string

  constructor(
    readonly owner: RunOwner,
    readonly start: Start,
    name?: string
  ) {
    this.name = name ?? start.configId
    this.cwd = owner.root
  }
  get revision() {
    return [
      this.state,
      this.outputLength,
      this.problems.items.size,
      this.debugReady,
      this.tests.length,
      this.error
    ]
      .join(':')
      .slice(0, 100)
  }
  summary(): ProjectRunSummary {
    return {
      handle: this.start.handle,
      name: this.name,
      state: this.state,
      startedAt: this.sinceMs
    }
  }
  snapshot(offset: number): ProjectRunSnapshot {
    return {
      ...this.summary(),
      revision: this.revision,
      output: this.output,
      outputEnd: this.outputLength,
      debugReady: this.debugReady,
      taskProblemCount: this.problems.count,
      omitted: this.omitted,
      exitCode: this.exitCode,
      error: this.error,
      offset,
      tests: this.tests.slice(offset, offset + 25),
      total: this.tests.length,
      failed: this.failures
    }
  }
  async source(binary: string, index: number) {
    const report = this.tests[index]
    if (!report) {
      return null
    }
    const held = await acquireOpenIdeaProject(binary, this.owner.root, this.owner.caller)
    try {
      return await runTestSource(held.server, this.owner.root, this.cwd, report)
    } finally {
      held.release()
    }
  }
  private append = (text: string) => {
    const plain = stripAnsiEscapeSequences(text)
    this.outputLength += plain.length
    this.output += plain
    if (this.output.length > OUTPUT_LIMIT) {
      this.omitted = true
      this.output = this.output.slice(-OUTPUT_LIMIT)
    }
  }
  private check = () => {
    if (this.stopping || this.failedDependency) {
      throw new Error('Task stopped')
    }
  }
  private async execute(held: Project, config: RunConfig, output: RunOutput = this.append) {
    this.check()
    const process = new OpenIdeaRunProcess(held.server)
    this.processes.add(process)
    try {
      return await process.start(config, output, () => {
        if (!this.stopping) {
          this.state = 'running'
        }
      })
    } finally {
      this.processes.delete(process)
    }
  }
  private runTasks(held: Project, plan: TaskPlan, debug: boolean) {
    this.problems.begin([...plan.steps.values()].some((step) => step.matchers?.length))
    return runTaskGraph(plan, debug, this.problems, {
      execute: (config, output) => this.execute(held, config, output),
      append: this.append,
      check: this.check,
      exit: (code) => {
        this.exitCode = code
      },
      ready: () => {
        this.watcherReady = true
      },
      stop: async () => {
        this.failedDependency = true
        await Promise.allSettled([...this.processes].map((child) => child.stop()))
      }
    })
  }
  private async resolveConfig(held: Project): Promise<RunConfig> {
    if (this.start.sourceTest) {
      const trust = await held.server.invoke<{ trusted: boolean }>('project_trust_status', {
        path: this.owner.root
      })
      if (!trust.trusted) {
        throw new Error('Trust this workspace to run tests')
      }
      return loadSourceTestConfig(
        held.server,
        this.owner.root,
        this.start.sourceTest,
        this.start.configId
      )
    }
    const item = (await loadRunConfigs(held.server)).find(
      ({ summary }) =>
        summary.id === this.start.configId && summary.revision === this.start.revision
    )
    if (!item) {
      throw new Error('Run configuration changed. Refresh the configuration list.')
    }
    return item.config
  }

  async launch(binary: string, prepared?: TaskPlan) {
    const debug = Boolean(prepared)
    let held: Project | undefined
    try {
      held = await acquireOpenIdeaProject(binary, this.owner.root, this.owner.caller)
      this.check()
      if (prepared || this.start.configId.startsWith('vscode-task:')) {
        if (!prepared) {
          const trust = await held.server.invoke<{ trusted: boolean }>('project_trust_status', {
            path: this.owner.root
          })
          if (!trust.trusted) {
            throw new Error('Trust this workspace to run tasks')
          }
          const tasks = await readWorkspaceTasks(this.owner.root)
          const label = this.start.configId.slice('vscode-task:'.length)
          if (tasks.summary(label).revision !== this.start.revision) {
            throw new Error('Task configuration changed. Refresh the configuration list.')
          }
          this.name = label
          const file = this.start.activeFile
            ? await canonicalProjectPath(this.owner.root, this.start.activeFile)
            : undefined
          prepared = await tasks.plan(label, file)
        }
        await this.runTasks(held, prepared, debug)
      } else {
        const config = await this.resolveConfig(held)
        this.name = config.name
        this.cwd = resolve(this.owner.root, config.cwd ?? '.')
        const { id, code } = await this.execute(held, config)
        this.exitCode = code
        this.state = 'collecting'
        if (config.isTest) {
          this.tests = await readRunReports(held.server, id, this.sinceMs)
          this.failures = this.tests.filter((t) => t.status === 'failed').length
        }
      }
      this.state = this.stopping ? 'stopped' : 'finished'
    } catch (error) {
      this.state = this.stopping ? 'stopped' : 'error'
      if (!this.stopping) {
        this.error = error instanceof Error ? error.message : String(error)
      }
    } finally {
      held?.release()
    }
  }
  fail(message: string) {
    this.state = 'error'
    this.error = message
  }
  async stop() {
    if (!['starting', 'running', 'stopping'].includes(this.state)) {
      return
    }
    const previous = this.state
    this.stopping = true
    this.state = 'stopping'
    try {
      await Promise.all([...this.processes].map((child) => child.stop()))
    } catch (error) {
      if (this.state === 'stopping') {
        this.stopping = false
        this.state = previous
        this.error = error instanceof Error ? error.message : String(error)
      }
      throw error
    }
  }
}
