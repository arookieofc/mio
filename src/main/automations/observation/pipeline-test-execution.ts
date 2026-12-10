import type { AutomationPrecheckResult } from '../../../shared/automations/history/automation-run'
import { didAutomationPrecheckPass } from '../../../shared/automations/launch/automation-precheck'
import type {
  PipelineRuntimeTarget,
  PipelineTestEvidence,
  PipelineTestGate
} from '../../../shared/automations/pipeline-runtime'
import { errorMessage } from '../../../shared/errors/error-message'
import { runWorkflowCommand } from '../dispatch/workflow-command-shell'
import { failedPrecheckResult, runAutomationPrecheck } from '../dispatch/precheck-runner'

export async function executePipelineTest(
  test: PipelineTestGate,
  destination: PipelineRuntimeTarget | undefined,
  signal: AbortSignal
): Promise<PipelineTestEvidence> {
  const startedAt = Date.now()
  if (!destination) {
    return failedPrecheckResult(test, startedAt, 'No checkout was recorded for this workflow.')
  }
  const { cwd, connectionId } = destination
  const target = connectionId
    ? { type: 'ssh' as const, cwd, connectionId }
    : { type: 'local' as const, cwd }
  if ('workingTree' in test) {
    return runWorkflowCommand(test, target, signal, test.shell, 'observe-files')
  }
  const run = (command: string, timeoutSeconds: number) =>
    runAutomationPrecheck({ precheck: { command, timeoutSeconds }, target, signal })

  async function cleanHead(): Promise<string> {
    const head = await run('git rev-parse --verify HEAD', 15)
    const sha = head.stdout.trim()
    if (!didAutomationPrecheckPass(head) || !/^[0-9a-f]{40,64}$/.test(sha)) {
      throw new Error('The test gate requires a committed Git checkout.')
    }
    const status = await run('git status --porcelain --untracked-files=normal', 15)
    if (!didAutomationPrecheckPass(status) || status.stdout.trim()) {
      throw new Error('The test gate requires a clean Git checkout.')
    }
    return sha
  }

  let headSha: string | undefined
  let result: AutomationPrecheckResult | undefined
  try {
    headSha = await cleanHead()
    result = await run(test.command, test.timeoutSeconds)
    if ((await cleanHead()) !== headSha) {
      throw new Error('The checkout switched commits during the test.')
    }
    return { ...result, headSha }
  } catch (error) {
    signal.throwIfAborted()
    const message = errorMessage(error)
    return result ? { ...result, error: message } : failedPrecheckResult(test, startedAt, message)
  }
}

export function pipelineTestReport(result: PipelineTestEvidence): string {
  const exit = result.timedOut ? 'Timed out' : `Exit code: ${result.exitCode ?? 'unavailable'}`
  return [
    `$ ${result.command}`,
    `${exit} (${result.durationMs} ms)`,
    result.headSha && `Commit: ${result.headSha}`,
    result.error,
    result.stderr,
    result.stdout
  ]
    .filter(Boolean)
    .join('\n')
}
