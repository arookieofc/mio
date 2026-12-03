import { resolve } from 'node:path'
import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type {
  OpenIdeaRunOperation,
  OpenIdeaRunResult,
  ProjectRunSnapshot,
  ProjectRunSummary,
  ProjectTestCase
} from '../../../shared/rpc-contract/editor/openidea-run'
import { acquireOpenIdeaProject } from './openidea-project'
import { readWorkspaceDebugPresets } from './openidea-debug-presets'
import { loadRunConfigs } from './openidea-run-configs'
import { readRunReports, runTestSource } from './openidea-run-reports'

type Owner = { caller: string; root: string; worktreeId: string }
type Project = Awaited<ReturnType<typeof acquireOpenIdeaProject>>
type Start = Extract<OpenIdeaRunOperation, { kind: 'start' }>
type Exit = { type: string; run: number; code: number | null }
const runs = new Map<string, ProjectRun>()
const OUTPUT_LIMIT = 64 * 1024
const RETENTION_MS = 15 * 60_000
const sameOwner = (a: Owner, b: Owner) =>
  a.caller === b.caller && a.root === b.root && a.worktreeId === b.worktreeId

class ProjectRun {
  name: string
  state: ProjectRunSummary['state'] = 'starting'
  private output = ''
  private outputLength = 0
  private stopping = false
  private omitted = false
  private exitCode: number | null = null
  private error = ''
  private tests: ProjectTestCase[] = []
  private failures = 0
  private runId?: number
  private channel?: number
  private held?: Project
  private cleanup?: () => void
  private finalized = false
  private readonly sinceMs = Date.now()
  private cwd: string

  constructor(
    readonly owner: Owner,
    readonly start: Start
  ) {
    this.name = start.configId
    this.cwd = owner.root
  }

  get revision() {
    return [this.state, this.outputLength, this.tests.length].join(':')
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

  async launch(binary: string) {
    try {
      const held = await acquireOpenIdeaProject(binary, this.owner.root, this.owner.caller)
      this.held = held
      const { server } = held
      const item = (await loadRunConfigs(server)).find(
        ({ summary }) =>
          summary.id === this.start.configId && summary.revision === this.start.revision
      )
      if (!item) {
        throw new Error('Run configuration changed. Refresh the configuration list.')
      }
      this.name = item.summary.name
      this.cwd = resolve(this.owner.root, item.config.cwd ?? '.')
      if (this.state === 'stopping') {
        this.finish()
        return
      }
      const channel = server.outputChannel<{ text: string }>(({ text }) => {
        this.outputLength += text.length
        this.output += stripAnsiEscapeSequences(text)
        if (this.output.length > OUTPUT_LIMIT) {
          this.omitted = true
          this.output = this.output.slice(-OUTPUT_LIMIT)
        }
      })
      this.channel = channel.id
      const earlyExits = new Map<number, number | null>()
      const events = server.onEvent<Exit>(({ event }) => {
        if (event.type !== 'runExited') {
          return
        }
        if (this.runId === undefined) {
          earlyExits.set(event.run, event.code)
          return
        }
        if (event.run === this.runId) {
          void this.exited(event.code, item.summary.isTest)
        }
      })
      const closed = server.onClose(() =>
        this.finish(new Error('The project runtime disconnected.'))
      )
      this.cleanup = () => {
        channel.dispose()
        events.dispose()
        closed.dispose()
      }
      const info = await server.invoke<{ id: number }>(
        'run_start',
        { config: item.config, onOutput: { $channel: channel.id }, request: channel.id },
        null
      )
      this.runId = info.id
      if (earlyExits.has(info.id)) {
        await this.exited(earlyExits.get(info.id) ?? null, item.summary.isTest)
      } else if (this.stopping && !this.finalized) {
        await this.stop().catch(() => {})
      } else if (!this.finalized) {
        this.state = 'running'
      }
      earlyExits.clear()
    } catch (error) {
      if (this.stopping && error instanceof Error && error.message.startsWith('{')) {
        try {
          if (JSON.parse(error.message)?.kind === 'cancelled') {
            this.finish()
            return
          }
        } catch {
          // Non-JSON errors retain the original launch failure.
        }
      }
      this.finish(error)
    }
  }

  async stop() {
    if (this.state !== 'starting' && this.state !== 'running' && this.state !== 'stopping') {
      return
    }
    this.error = ''
    this.stopping = true
    this.state = 'stopping'
    const server = this.held?.server
    try {
      if (server && this.runId !== undefined) {
        await server.invoke('run_stop', { id: this.runId })
      } else if (server && this.channel !== undefined) {
        await server.invoke('cancel_request', { id: this.channel })
      }
    } catch (error) {
      if (!this.finalized && this.state === 'stopping') {
        this.stopping = false
        this.state = this.runId === undefined ? 'starting' : 'running'
        this.error = error instanceof Error ? error.message : String(error)
      }
      throw error
    }
  }

  private async exited(code: number | null, isTest: boolean) {
    if (this.finalized || this.state === 'collecting') {
      return
    }
    this.exitCode = code
    this.state = 'collecting'
    try {
      if (isTest && this.held && this.runId !== undefined) {
        this.tests = await readRunReports(this.held.server, this.runId, this.sinceMs)
        this.failures = this.tests.filter((test) => test.status === 'failed').length
      }
      this.finish()
    } catch (error) {
      this.finish(error)
    }
  }

  private finish(error?: unknown) {
    if (this.finalized) {
      return
    }
    this.finalized = true
    this.state = error === undefined ? (this.stopping ? 'stopped' : 'finished') : 'error'
    if (error !== undefined) {
      this.error = error instanceof Error ? error.message : String(error)
    }
    this.cleanup?.()
    this.held?.release()
    this.held = undefined
    this.cleanup = undefined
    setTimeout(() => runs.delete(this.start.handle), RETENTION_MS).unref()
  }
}

export async function runProjectOperation(
  binary: string,
  owner: Owner,
  op: OpenIdeaRunOperation
): Promise<OpenIdeaRunResult> {
  if (op.kind === 'catalog' || op.kind === 'debugPresets') {
    const held = await acquireOpenIdeaProject(binary, owner.root, owner.caller)
    try {
      const trust = await held.server.invoke<{ trusted: boolean }>('project_trust_status', {
        path: owner.root
      })
      if (!trust.trusted) {
        return { kind: 'restricted', root: owner.root }
      }
      if (op.kind === 'debugPresets') {
        return {
          kind: 'debugPresets',
          presets: await readWorkspaceDebugPresets(owner.root, op.activeFile)
        }
      }
      const configs = await loadRunConfigs(held.server)
      return {
        kind: 'catalog',
        configs: configs.map(({ summary }) => summary),
        runs: Array.from(runs.values())
          .filter((run) => sameOwner(run.owner, owner))
          .toReversed()
          .map((run) => run.summary())
      }
    } finally {
      held.release()
    }
  }
  let run = runs.get(op.handle)
  if (op.kind === 'start' && !run) {
    if (
      Array.from(runs.values()).some(
        (other) =>
          other.owner.root === owner.root &&
          other.owner.caller === owner.caller &&
          other.owner.worktreeId !== owner.worktreeId &&
          other.start.configId === op.configId &&
          ['starting', 'running', 'stopping'].includes(other.state)
      )
    ) {
      throw new Error('This configuration is running in another workspace for the same project')
    }
    run = new ProjectRun(owner, op)
    runs.set(op.handle, run)
    void run.launch(binary)
  }
  if (
    !run ||
    !sameOwner(run.owner, owner) ||
    (op.kind === 'start' &&
      (run.start.revision !== op.revision || run.start.configId !== op.configId))
  ) {
    throw new Error('Project run is unavailable in this workspace')
  }
  if (op.kind === 'source') {
    return { kind: 'source', location: await run.source(binary, op.index) }
  }
  if (op.kind === 'stop') {
    await run.stop()
  }
  if (op.kind === 'read' && op.revision === run.revision) {
    return { kind: 'unchanged' }
  }
  return { kind: 'run', run: run.snapshot(op.kind === 'read' ? op.offset : 0) }
}
