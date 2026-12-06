import { realpath } from 'node:fs/promises'
import type { Automation } from '../../../shared/automations/automation-definition'
import type { AutomationRun } from '../../../shared/automations/history/automation-run'
import { canonicalAgentSessionDigest } from '../../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import {
  getRepoExecutionHostId,
  parseExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { splitWorktreeIdForFilesystem } from '../../../shared/worktree/id'
import { resolveWorktreeHostPath } from '../../../shared/git/metadata/git-metadata-path'
import { canonicalWorktreePath } from '../../git/worktrees/catalog/worktree-path-comparison'
import { resolveBranchSnapshotIdentity } from '../../git/refs/snapshot/branch-ref-snapshot-identity'
import type { Store } from '../../persistence/loading-store/store'
import type { AutomationRunTargetResult } from '../ownership/run-target-resolution'
import type { AutomationRunWriter } from '../run-history/run-writer'
import { runWorkflowCommand } from './workflow-command-shell'
import { getLocalProjectWorktreeGitOptions } from '../../workspaces/execution-host/project-runtime-git-options'

export async function workflowCheckoutReservation(
  store: Store,
  automation: Automation,
  target: AutomationRunTargetResult
): Promise<AutomationRun['checkoutReservation']> {
  if (!automation.pipeline || !target.ok) {
    return undefined
  }

  const host = parseExecutionHostId(
    'repo' in target
      ? getRepoExecutionHostId(target.repo)
      : 'hostId' in target
        ? target.hostId
        : target.connectionId
          ? `ssh:${target.connectionId}`
          : 'local'
  )
  if (!host || host.kind === 'runtime') {
    throw new Error('The workflow host does not serve this checkout.')
  }
  const cwd =
    'repo' in target && automation.workspaceId
      ? (splitWorktreeIdForFilesystem(automation.workspaceId)?.worktreePath ?? target.cwd)
      : target.cwd
  let path: string
  if (host.kind === 'ssh') {
    const result = await runWorkflowCommand(
      {
        command:
          'if root=$(git rev-parse --show-toplevel 2>/dev/null); then cd "$root" || exit; fi; pwd -P',
        timeoutSeconds: 10
      },
      { type: 'ssh', cwd, connectionId: host.targetId },
      AbortSignal.timeout(15_000)
    )
    path = result.stdout.replace(/\r?\n$/, '')
    if (result.exitCode !== 0 || result.stdoutTruncated || !path.startsWith('/')) {
      throw new Error(result.error ?? 'The SSH checkout could not be identified.')
    }
  } else {
    const options = 'repo' in target ? getLocalProjectWorktreeGitOptions(store, target.repo) : {}
    const checkout = await resolveBranchSnapshotIdentity(cwd, options)
    path = canonicalWorktreePath(
      checkout?.gitDir ?? (await realpath(resolveWorktreeHostPath(cwd, options) ?? cwd))
    )
  }
  const { lastRunAt: _last, updatedAt: _updated, nextRunAt: _next, ...definition } = automation
  return {
    key: canonicalAgentSessionDigest({ host: host.id, path }),
    definition: canonicalAgentSessionDigest(
      'hostId' in target ? { ...definition, cwd } : definition
    )
  }
}

export async function createDispatchableAutomationRun(
  store: Store,
  runs: AutomationRunWriter,
  target: AutomationRunTargetResult,
  ...args: Parameters<AutomationRunWriter['createRun']>
): Promise<AutomationRun> {
  const [automation, at, trigger, event, id, issue, pipelineNodeOverrides] = args
  let checkoutReservation: AutomationRun['checkoutReservation']
  try {
    checkoutReservation = await workflowCheckoutReservation(store, automation, target)
  } catch (error) {
    const run = await runs.createRun(...args)
    if (run.status !== 'pending' || run.checkoutReservation) {
      return run
    }
    return runs.updateRun({
      runId: run.id,
      status: 'dispatch_failed',
      error: error instanceof Error ? error.message : String(error)
    })
  }
  return runs.createRun(
    automation,
    at,
    trigger,
    event,
    id,
    issue,
    pipelineNodeOverrides,
    checkoutReservation
  )
}
