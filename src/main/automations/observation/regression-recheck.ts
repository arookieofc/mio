import { mkdtemp, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AutomationPrecheckResult } from '../../../shared/automations/history/automation-run'
import type { BugfixRegression } from '../../../shared/automations/bugfix-regression'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'

export function matchesRegressionObservation(
  result: AutomationPrecheckResult,
  spec: BugfixRegression,
  red: boolean
) {
  const lines = [result.stdout, result.stderr].flatMap((stream) =>
    stream.split(/\r?\n/).map((line) => line.trim())
  )
  return (
    !result.error &&
    !result.timedOut &&
    !result.stdoutTruncated &&
    !result.stderrTruncated &&
    result.exitCode !== null &&
    (red ? result.exitCode > 0 : result.exitCode === 0) &&
    lines.includes(red ? spec.failure : spec.success) &&
    !lines.includes(red ? spec.success : spec.failure)
  )
}

export async function replayRegressionOnBaseline(
  cwd: string,
  baseline: string,
  candidate: string,
  paths: string[],
  runProbe: (cwd: string) => Promise<AutomationPrecheckResult>,
  signal: AbortSignal
) {
  const temporary = await mkdtemp(join(tmpdir(), 'mio-regression-'))
  const checkout = join(temporary, 'baseline')
  let attached = false
  try {
    await gitExecFileAsync(['worktree', 'add', '--detach', checkout, baseline], { cwd, signal })
    attached = true
    await gitExecFileAsync(
      [
        '--literal-pathspecs',
        'restore',
        '--source',
        candidate,
        '--staged',
        '--worktree',
        '--',
        ...paths
      ],
      { cwd: checkout, signal }
    )
    const inputTree = (await gitExecFileAsync(['write-tree'], { cwd: checkout, signal })).stdout
    const probe = await runProbe(checkout)
    await gitExecFileAsync(['diff', '--exit-code', '--quiet'], { cwd: checkout, signal })
    const outputTree = (await gitExecFileAsync(['write-tree'], { cwd: checkout, signal })).stdout
    const head = (
      await gitExecFileAsync(['rev-parse', 'HEAD'], { cwd: checkout, signal })
    ).stdout.trim()
    if (inputTree !== outputTree || head !== baseline) {
      throw new Error('The regression probe modified its baseline.')
    }
    return probe
  } finally {
    if (attached) {
      await gitExecFileAsync(['worktree', 'remove', '--force', checkout], { cwd })
    }
    await rmdir(temporary)
  }
}
