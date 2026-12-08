import { runProcess } from '@mio/process-host'
import { windowsSystem32Binary } from '@mio/process-host/windows-system-binary'
import { regressionSandboxInvocation } from './workflow-regression-sandbox'
import { getSshConnectionManager } from '../../ssh/targets/ssh-target-registry'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import { buildWslExecArgs } from '../../../shared/shell/wsl/wsl-login-shell-command'
import type {
  PipelineTestEvidence,
  WorkflowCommandShell
} from '../../../shared/automations/pipeline-runtime'
import { observeWorkflowShellFiles } from './workflow-shell-file-observation'
import {
  failedPrecheckResult,
  runSshChannelPrecheck,
  type AutomationPrecheckExecutionTarget
} from './precheck-runner'
import type { AutomationPrecheck } from '../../../shared/automations/automation-definition'
import { MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS } from '../../../shared/automations/launch/automation-precheck'
import { errorMessage } from '../../../shared/errors/error-message'

function shellInvocation(shell: Exclude<WorkflowCommandShell, 'auto'>, command: string) {
  switch (shell) {
    case 'powershell':
    case 'pwsh':
      return { program: shell, args: ['-NoProfile', '-NonInteractive', '-Command', command] }
    case 'bash':
      return { program: 'bash', args: ['-lc', command] }
    case 'sh':
      return { program: 'sh', args: ['-c', command] }
    case 'wsl':
      return { program: 'wsl.exe', args: buildWslExecArgs(undefined, ['sh', '-lc', command]) }
    case 'cmd':
      // The command is the user's shell script, never a string assembled from file arguments.
      return {
        program: 'cmd.exe',
        args: ['/d', '/s', '/c', `"${command}"`],
        windowsVerbatimArguments: true
      }
  }
}

export async function runWorkflowCommand(
  precheck: AutomationPrecheck,
  target: AutomationPrecheckExecutionTarget,
  signal: AbortSignal,
  shell: WorkflowCommandShell = 'auto',
  execution: 'direct' | 'observe-files' | 'workspace-sandbox' = 'direct'
): Promise<PipelineTestEvidence> {
  signal.throwIfAborted()
  const startedAt = Date.now()
  try {
    const { command, timeoutSeconds } = precheck
    const sandboxed = execution === 'workspace-sandbox'
    const observeFiles = execution === 'observe-files'
    if (sandboxed && (target.type !== 'local' || shell !== 'auto' || parseWslUncPath(target.cwd))) {
      throw new Error('Run this check on the Mio host that owns the workspace.')
    }
    if (target.type === 'ssh') {
      const connection = getSshConnectionManager()?.getConnection(target.connectionId)
      if (connection?.getState().status !== 'connected') {
        throw new Error('SSH target is not connected.')
      }
      const invocation = shell === 'auto' ? undefined : shellInvocation(shell, command)
      const script = invocation
        ? [invocation.program, ...invocation.args].map(quotePosixShell).join(' ')
        : command
      const channel = await connection.execWithClosedStdin(
        `cd ${quotePosixShell(target.cwd)} && ${script}`
      )
      return {
        ...(await runSshChannelPrecheck({ precheck, channel, startedAt, signal })),
        ...(observeFiles ? { shellFiles: { state: 'unavailable' } } : {})
      }
    }
    const windows = process.platform === 'win32'
    const guest = windows ? parseWslUncPath(target.cwd) : null
    const selected = shell === 'auto' ? (guest ? 'wsl' : windows ? 'cmd' : 'sh') : shell
    const invocation =
      guest && (selected === 'wsl' || selected === 'sh' || selected === 'bash')
        ? {
            program: 'wsl.exe',
            args: [
              '--cd',
              guest.linuxPath,
              ...buildWslExecArgs(guest.distro, [
                selected === 'bash' ? 'bash' : 'sh',
                '-lc',
                command
              ])
            ]
          }
        : shellInvocation(selected, command)
    const spec: Parameters<typeof runProcess>[0] = {
      ...invocation,
      program:
        windows && (invocation.program === 'cmd.exe' || invocation.program === 'wsl.exe')
          ? windowsSystem32Binary(invocation.program)
          : invocation.program,
      cwd: guest && invocation.program === 'wsl.exe' ? undefined : target.cwd,
      signal,
      maxOutputBytes: MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS * 4,
      timeoutMs: timeoutSeconds * 1000
    }
    const observed = observeFiles ? await observeWorkflowShellFiles(spec, signal) : undefined
    const executionSpec = sandboxed
      ? { ...spec, ...(await regressionSandboxInvocation(command, target.cwd)) }
      : spec
    const result = observed?.result ?? (await runProcess(executionSpec, 'tail'))
    const completedAt = Date.now()
    return {
      command,
      exitCode: result.timedOut ? null : result.code,
      timedOut: result.timedOut,
      durationMs: completedAt - startedAt,
      stdout: result.stdout.slice(-MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS),
      stderr: result.stderr.slice(-MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS),
      stdoutTruncated:
        result.outputTruncated === true ||
        result.stdout.length > MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS,
      stderrTruncated:
        result.outputTruncated === true ||
        result.stderr.length > MAX_AUTOMATION_PRECHECK_OUTPUT_CHARS,
      error: result.timedOut ? `Command timed out after ${timeoutSeconds}s.` : null,
      startedAt,
      completedAt,
      ...(observed ? { shellFiles: observed.evidence } : {})
    }
  } catch (error) {
    signal.throwIfAborted()
    return failedPrecheckResult(precheck, startedAt, errorMessage(error))
  }
}
