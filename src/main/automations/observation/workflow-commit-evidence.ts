import { randomUUID } from 'node:crypto'
import type { PipelineRuntimeTarget } from '../../../shared/automations/pipeline-runtime'
import { didAutomationPrecheckPass } from '../../../shared/automations/launch/automation-precheck'
import { runWorkflowCommand } from '../dispatch/workflow-command-shell'

export function stampWorkflowCommit(message: string, runId: string, taskId: string) {
  const receipt = `Mio-Commit-Receipt: ${randomUUID()}`
  return {
    message: `${message.trimEnd()}\n\nMio-Run: ${runId}\nMio-Task: ${taskId}\n${receipt}`,
    receipt
  }
}

export async function readWorkflowCommitEvidence(
  destination: PipelineRuntimeTarget,
  receipt: string,
  signal: AbortSignal
): Promise<{ commitSha?: string; commitPaths?: string[] }> {
  const target = destination.connectionId
    ? { type: 'ssh' as const, cwd: destination.cwd, connectionId: destination.connectionId }
    : { type: 'local' as const, cwd: destination.cwd }
  const run = (command: string) =>
    runWorkflowCommand({ command, timeoutSeconds: 15 }, target, signal)
  const head = await run('git --no-pager log -1 --no-color --no-decorate --format=raw HEAD')
  const lines = head.stdout.split(/\r?\n/)
  const sha = /^commit ((?:[a-f0-9]{40}|[a-f0-9]{64}))$/.exec(lines[0])?.[1]
  if (
    !didAutomationPrecheckPass(head) ||
    head.stdoutTruncated ||
    !sha ||
    !lines.includes(`    ${receipt}`)
  ) {
    return {}
  }
  const paths = await run(`git diff-tree --root --no-commit-id --name-only -r -z ${sha}`)
  return {
    commitSha: sha,
    ...(didAutomationPrecheckPass(paths) && !paths.stdoutTruncated
      ? { commitPaths: paths.stdout.split('\0').filter(Boolean) }
      : {})
  }
}
