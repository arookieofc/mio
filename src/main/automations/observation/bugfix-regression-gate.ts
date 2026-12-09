import { createHash } from 'node:crypto'
import type { RegressionEvidence } from '../../../shared/automations/bugfix-regression'
import type {
  PipelineExecution,
  PipelineVisit
} from '../../../shared/automations/automation-pipeline'
import type {
  PipelineTestEvidence,
  PipelineTestGate
} from '../../../shared/automations/pipeline-runtime'
import { checkToolCommandAllowed } from '../../../shared/harness/harness-policy'
import { didAutomationPrecheckPass } from '../../../shared/automations/launch/automation-precheck'
import { errorMessage } from '../../../shared/errors/error-message'
import { gitExecFileAsync } from '../../git/command-runner/git-exec-file'
import { runWorkflowCommand } from '../dispatch/workflow-command-shell'
import { failedPrecheckResult } from '../dispatch/precheck-runner'
import { matchesRegressionObservation, replayRegressionOnBaseline } from './regression-recheck'
import { assessBugfixRisk } from './assess-bugfix-risk'
import type { ProjectWorkflowRuntime } from './workflow-git-target'
import { runtimeFileSshTargetId } from '../../runtime/files/file-target'

type RegressionGate = Extract<PipelineTestGate, { regression: unknown }>

function precedingEvidence(
  state: PipelineExecution,
  visit: PipelineVisit,
  phase: RegressionEvidence['phase']
) {
  const byTask = new Map(state.visits.map((item) => [item.taskId, item]))
  const pending = [...visit.parents]
  const seen = new Set<string>()
  for (const task of pending) {
    if (seen.has(task)) {
      continue
    }
    seen.add(task)
    const parent = byTask.get(task)
    if (parent?.test?.regression?.phase === phase && didAutomationPrecheckPass(parent.test)) {
      return parent.test.regression
    }
    if (parent) {
      pending.push(...parent.parents)
    }
  }
  throw new Error(`Missing a successful ${phase} visit on this route.`)
}

export async function executeRegressionGate(
  gate: RegressionGate,
  state: PipelineExecution,
  visit: PipelineVisit,
  signal: AbortSignal,
  runtime?: ProjectWorkflowRuntime
): Promise<PipelineTestEvidence> {
  const started = Date.now()
  const receipt: RegressionEvidence = { phase: gate.operation }
  try {
    const target = state.graph.runtimeTarget
    if (!target || target.connectionId) {
      throw new Error('Run the regression workflow on the Mio host that owns the Git checkout.')
    }
    const policy = state.graph.harnessPolicy
    if (!policy) {
      throw new Error('The regression workflow has no recorded harness policy.')
    }
    const { cwd } = target
    if (!target.workspaceId || !runtime) {
      throw new Error('Choose a workspace for the regression workflow.')
    }
    const workspace = await runtime.resolveRuntimeFileTarget(`id:${target.workspaceId}`)
    if (workspace.worktree.path !== cwd || runtimeFileSshTargetId(workspace)) {
      throw new Error('The regression workspace moved. Choose the workspace again.')
    }
    const git = async (args: string[]) => (await gitExecFileAsync(args, { cwd, signal })).stdout
    if ((await git(['rev-parse', '--show-prefix'])).trim()) {
      throw new Error('Choose the Git checkout root for the regression workflow.')
    }
    async function cleanHead() {
      const head = (await git(['rev-parse', '--verify', 'HEAD^{commit}'])).trim()
      if (await git(['status', '--porcelain', '--untracked-files=normal'])) {
        throw new Error('The regression workflow needs a clean, committed candidate.')
      }
      return head
    }
    const head = await cleanHead()
    const baseline =
      gate.operation === 'baseline' ? head : precedingEvidence(state, visit, 'baseline').checkedSha
    if (!baseline) {
      throw new Error('The original commit is unavailable.')
    }
    receipt.baselineSha = baseline
    receipt.checkedSha = head
    const redReceipt =
      gate.operation === 'verify-fix' ? precedingEvidence(state, visit, 'reproduce') : undefined
    const spec =
      gate.regression !== 'from-run'
        ? gate.regression
        : gate.operation === 'reproduce'
          ? state.visits.find(
              (parent) => visit.parents.length === 1 && parent.taskId === visit.parents[0]
            )?.acceptance
          : redReceipt?.acceptance
    if (gate.operation !== 'baseline') {
      if (!spec) {
        throw new Error('The verified reproduction has no recorded acceptance criterion.')
      }
      if (gate.regression === 'from-run' && gate.operation === 'reproduce') {
        receipt.acceptance = spec
      }
      await git(['merge-base', '--is-ancestor', baseline, head])
      const paths = [...new Set(spec.inputs)].sort()
      const tree = await git(['--literal-pathspecs', 'ls-tree', '-z', head, '--', ...paths])
      const files = tree.split('\0').filter(Boolean)
      if (
        files.length !== paths.length ||
        files.some((row) => !/^100(?:644|755) blob [a-f0-9]+\t/.test(row))
      ) {
        throw new Error('Commit every declared regression input as a regular file before checking.')
      }
      receipt.checkHash = createHash('sha256')
        .update(JSON.stringify([spec.command, spec.failure, spec.success, tree]))
        .digest('hex')
      const run = async (command: string, workdir = cwd) => {
        const permission = checkToolCommandAllowed(command, policy)
        if (!permission.allowed) {
          throw new Error(permission.reason)
        }
        return runWorkflowCommand(
          { command, timeoutSeconds: gate.timeoutSeconds },
          { type: 'local', cwd: workdir },
          signal,
          gate.shell,
          gate.regression === 'from-run' ? 'workspace-sandbox' : 'direct'
        )
      }
      if (gate.operation === 'reproduce') {
        const changes = await git(['diff', '--no-renames', '--name-only', '-z', baseline, head])
        if (changes.split('\0').some((path) => path && !paths.includes(path))) {
          throw new Error('The reproduction commit changed files outside the declared test inputs.')
        }
      } else {
        const red = redReceipt
        if (!red?.checkedSha || red.checkedSha === head) {
          throw new Error('Commit a fix after reproducing the defect.')
        }
        await git(['merge-base', '--is-ancestor', red.checkedSha, head])
        if (red.checkHash !== receipt.checkHash) {
          receipt.baselineProbe = await replayRegressionOnBaseline(
            cwd,
            baseline,
            head,
            paths,
            (dir) => run(spec.command, dir),
            signal
          )
          if (!matchesRegressionObservation(receipt.baselineProbe, spec, true)) {
            throw new Error(
              'The revised check did not reproduce the defect on the original implementation.'
            )
          }
        }
        receipt.changeSummary = (
          await git(['diff', '--stat', '--no-color', red.checkedSha, head])
        ).slice(0, 4000)
      }
      const probe = await run(spec.command)
      receipt.probe = probe
      const red = gate.operation === 'reproduce'
      if (!matchesRegressionObservation(probe, spec, red)) {
        throw new Error(
          red
            ? 'Reproduction unconfirmed. Inspect the probe output and expected failure line.'
            : 'Fix unverified. Inspect the regression output and expected success line.'
        )
      }
      if (!red) {
        receipt.verification = await run(spec.verify)
        if (!didAutomationPrecheckPass(receipt.verification)) {
          throw new Error('Project verification failed. Inspect its command output.')
        }
        receipt.risk = await assessBugfixRisk(cwd, baseline, head, signal)
      }
      if ((await cleanHead()) !== head) {
        throw new Error('The checkout changed during verification.')
      }
    }
    return {
      ...failedPrecheckResult(gate, started, ''),
      exitCode: 0,
      error: null,
      headSha: head,
      regression: receipt,
      command: spec?.command ?? gate.command,
      stdout: [spec?.criterion, receipt.probe?.stdout, receipt.verification?.stdout]
        .filter(Boolean)
        .join('\n')
        .slice(-4000)
    }
  } catch (error) {
    signal.throwIfAborted()
    return {
      ...failedPrecheckResult(gate, started, errorMessage(error)),
      command: receipt.probe?.command ?? receipt.acceptance?.command ?? gate.command,
      regression: receipt
    }
  }
}
