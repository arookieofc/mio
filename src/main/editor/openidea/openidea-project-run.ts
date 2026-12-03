import { randomUUID } from 'node:crypto'
import type {
  OpenIdeaRunOperation,
  OpenIdeaRunResult,
  ProjectRunConfig
} from '../../../shared/rpc-contract/editor/openidea-run'
import { acquireOpenIdeaProject } from './openidea-project'
import { readWorkspaceDebugPresets } from './openidea-debug-presets'
import { loadRunConfigs } from './openidea-run-configs'
import { ProjectRun, type RunOwner } from './openidea-run-session'
import { readWorkspaceTasks, type TaskPlan } from './openidea-task-plan'
const runs = new Map<string, ProjectRun>()
const sameOwner = (a: RunOwner, b: RunOwner) =>
  a.caller === b.caller && a.root === b.root && a.worktreeId === b.worktreeId

function registerRun(binary: string, run: ProjectRun, plan?: TaskPlan) {
  const { owner } = run
  const conflict = Array.from(runs.values()).some(
    (other) =>
      other.owner.root === owner.root &&
      other.owner.caller === owner.caller &&
      other.owner.worktreeId !== owner.worktreeId &&
      other.start.configId === run.start.configId &&
      ['starting', 'running', 'stopping'].includes(other.state)
  )
  const message = 'This configuration is running in another workspace for the same project'
  if (conflict && !plan) {
    throw new Error(message)
  }
  runs.set(run.start.handle, run)
  void (conflict ? Promise.resolve(run.fail(message)) : run.launch(binary, plan)).finally(() =>
    setTimeout(() => runs.delete(run.start.handle), 15 * 60_000).unref()
  )
}

export function startDebugTask(
  binary: string,
  owner: RunOwner,
  summary: ProjectRunConfig,
  plan: TaskPlan
) {
  const run = new ProjectRun(
    owner,
    { kind: 'start', handle: randomUUID(), configId: summary.id, revision: summary.revision },
    summary.name
  )
  registerRun(binary, run, plan)
  return run
}
export async function runProjectOperation(
  binary: string,
  owner: RunOwner,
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
          presets: await readWorkspaceDebugPresets(owner.root, op.activeFile, op.taskProtocol === 1)
        }
      }
      const configs = await loadRunConfigs(held.server)
      return {
        kind: 'catalog',
        configs: [
          ...configs.map(({ summary }) => summary),
          ...(await readWorkspaceTasks(owner.root)).summaries
        ],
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
    run = new ProjectRun(owner, op)
    registerRun(binary, run)
  }
  if (
    !run ||
    !sameOwner(run.owner, owner) ||
    (op.kind === 'start' &&
      (run.start.revision !== op.revision ||
        run.start.configId !== op.configId ||
        run.start.activeFile !== op.activeFile))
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
