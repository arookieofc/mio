import {
  AutomationPipelineSchema,
  type AutomationPipelineNode
} from '../../../../shared/automations/automation-pipeline'
import type {
  BugfixRegression,
  RegressionPhase
} from '../../../../shared/automations/bugfix-regression'
import type { HarnessPolicy } from '../../../../shared/harness/harness-policy'
import type { WorkflowAgentSelection } from './workflow-agent-turn'

export function compileBugfixPipeline(
  regression: BugfixRegression | 'from-run',
  selection: WorkflowAgentSelection,
  harnessPolicy: HarnessPolicy,
  projectVerify?: string
) {
  const workerLaunch = {
    agent: selection.agent,
    model: selection.draft?.agent === selection.agent ? selection.draft.choices.model : undefined
  }
  function gate(operation: RegressionPhase, name: string, passed?: string): AutomationPipelineNode {
    return {
      id: operation,
      name,
      prompt: name,
      testGate: {
        workingTree: true,
        operation,
        command: regression === 'from-run' ? name : regression.command,
        regression,
        ...(regression === 'from-run' && operation === 'reproduce' && projectVerify
          ? { projectVerify }
          : {}),
        ...(regression === 'from-run' && operation === 'verify-fix'
          ? { failed: 'fix', maxAttempts: 3 }
          : {}),
        timeoutSeconds: 600,
        passed
      }
    }
  }
  const discover = regression === 'from-run'
  const investigate: AutomationPipelineNode = {
    id: 'investigate',
    name: 'Investigate reported behavior',
    workerLaunch,
    prompt: [
      'Read the original report, project tests and verification instructions. Leave the checkout unchanged. Identify the observable failure, expected behavior, a focused check and the project test command. If the expected behavior is genuinely ambiguous, report one specific question for the user and its possible outcomes. Otherwise report the plan without requesting approval.',
      projectVerify && `Project verification command: ${projectVerify}`
    ]
      .filter(Boolean)
      .join('\n')
  }
  const prepare = discover
    ? 'Prepare a check for the reported defect and any recorded user decision. Reuse existing tests, format changed tests with the project formatter, and commit only test inputs. Leave the implementation unchanged and the checkout clean. Send one JSON object as the successful report body: criterion, command, inputs (relative test paths), failure, success and verify. Identify stable whole lines from the named assertion, e.g. "test dotted_directory ... FAILED" and "test dotted_directory ... ok". Avoid suite summaries, elapsed times and partial lines. Check the passing output format on a known passing control if needed. The command must fail on the observed defect and pass on the fix. Use the project verification command. Mio runs both.'
    : `Investigate the reported defect. Clarify ambiguous expected behaviour with the user. Acceptance: ${regression.criterion}. Prepare the regression check. Commit only new or changed test inputs if needed: ${regression.inputs.join(', ')}. Leave implementation unchanged and the checkout clean. Mio runs the check.`
  return AutomationPipelineSchema.parse({
    entry: 'baseline',
    harnessPolicy,
    nodes: [
      gate('baseline', 'Record defect baseline', discover ? 'investigate' : 'locate'),
      ...(discover ? [investigate] : []),
      {
        id: 'locate',
        name: 'Prepare reproduction',
        workerLaunch,
        prompt: prepare
      },
      gate('reproduce', 'Reproduce on baseline', 'fix'),
      {
        id: 'fix',
        name: 'Fix reproduced defect',
        workerLaunch,
        prompt:
          'Fix the reproduced defect in this workspace and commit the candidate. Preserve the regression assertions and fixtures. On a return from verification, read the failed probe and project verification output from the previous visit. Correct the cause, including test formatting if required, and run the recorded project check. Leave the checkout clean. Do not push or merge. If a product decision blocks the fix, ask the coordinator to hold the task with the question for the user. Otherwise report the commit.'
      },
      gate('verify-fix', 'Verify candidate commit')
    ],
    edges: [
      ...(discover
        ? [
            { from: 'baseline', to: 'investigate' },
            { from: 'investigate', to: 'locate' }
          ]
        : [{ from: 'baseline', to: 'locate' }]),
      { from: 'locate', to: 'reproduce' },
      { from: 'reproduce', to: 'fix' },
      { from: 'fix', to: 'verify-fix' },
      ...(discover ? [{ from: 'verify-fix', to: 'fix' }] : [])
    ]
  })
}
