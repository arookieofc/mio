import type { WorkspaceDebugPreset } from '../../../shared/rpc-contract/editor/openidea-debug'
import { canonicalProjectPath } from './openidea-project-path'
import { startDebugTask } from './openidea-project-run'
import type { ProjectRun, RunOwner } from './openidea-run-session'
import { readWorkspaceTasks } from './openidea-task-plan'
import type { startOpenIdeaServer } from './openidea-server'

type Hooks = NonNullable<WorkspaceDebugPreset['workspaceTasks']>
export class DebugWorkspaceTasks {
  private hooks?: Hooks
  private preparing?: Promise<string | null>
  private before?: ProjectRun
  private stopping?: Promise<void>
  private after?: () => void
  private cancelled = false
  private rootSession?: number
  private readonly ended = new Set<number>()

  constructor(
    private readonly binary: string,
    private readonly owner: RunOwner
  ) {}
  prepare(server: ReturnType<typeof startOpenIdeaServer>, hooks: Hooks, watchReadiness: boolean) {
    if (this.preparing && !this.matches(hooks)) {
      throw new Error('Debug task configuration changed')
    }
    this.hooks = hooks
    this.preparing ??= this.load(server, hooks, watchReadiness)
    return this.preparing
  }
  private matches(hooks: Hooks | undefined) {
    return (
      this.hooks?.activeFile === hooks?.activeFile &&
      this.hooks?.before === hooks?.before &&
      this.hooks?.after === hooks?.after
    )
  }
  private async load(
    server: ReturnType<typeof startOpenIdeaServer>,
    hooks: Hooks,
    watchReadiness: boolean
  ) {
    const { root } = this.owner
    const trust = await server.invoke<{ trusted: boolean }>('project_trust_status', { path: root })
    if (!trust.trusted) {
      throw new Error('Trust this workspace to run debug tasks')
    }
    const file = await canonicalProjectPath(root, hooks.activeFile)
    const tasks = await readWorkspaceTasks(root)
    const resolve = async (label: string | undefined) => {
      if (!label) {
        return undefined
      }
      const plan = await tasks.plan(label, file)
      if (!watchReadiness && [...plan.steps.values()].some((step) => step.background)) {
        throw new Error('Update the Orca client to launch a background debug task')
      }
      return () => startDebugTask(this.binary, this.owner, tasks.summary(plan.root), plan)
    }
    const [pre, post] = await Promise.all([resolve(hooks.before), resolve(hooks.after)])
    if (this.cancelled) {
      throw new Error('Debug session has ended')
    }
    this.after = post
    this.before = pre?.()
    return this.before?.start.handle ?? null
  }
  async check(hooks: Hooks | undefined) {
    if (!this.matches(hooks)) {
      throw new Error('Debug tasks must be prepared before launching')
    }
    await this.preparing
    if (this.cancelled) {
      throw new Error('Debug session has ended')
    }
    const run = this.before?.snapshot(0)
    if (run && !run.debugReady && (run.state !== 'finished' || run.exitCode !== 0)) {
      throw new Error(run.error || 'The pre-launch task has not completed successfully')
    }
  }
  started(id: number) {
    this.rootSession = id
    if (this.ended.has(id)) {
      this.finish()
    }
    this.ended.clear()
  }
  exited(id: number) {
    if (!this.after) {
      return
    }
    if (this.rootSession === id) {
      this.finish()
    } else if (this.rootSession === undefined) {
      this.ended.add(id)
    }
  }
  stopPreparing() {
    this.cancelled = true
    return this.stopBefore()
  }
  private stopBefore() {
    this.stopping ??= this.before?.stop().catch((error) => {
      this.stopping = undefined
      throw error
    })
    return this.stopping
  }
  finish() {
    if (this.rootSession === undefined) {
      return
    }
    if (this.before?.debugReady) {
      void this.stopBefore()?.catch(() => {})
    }
    const after = this.after
    this.after = undefined
    after?.()
  }
}
