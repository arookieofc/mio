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
  regression: BugfixRegression,
  selection: WorkflowAgentSelection,
  harnessPolicy: HarnessPolicy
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
        command: regression.command,
        regression,
        timeoutSeconds: 600,
        passed
      }
    }
  }
  return AutomationPipelineSchema.parse({
    entry: 'baseline',
    harnessPolicy,
    nodes: [
      gate('baseline', 'Record defect baseline', 'locate'),
      {
        id: 'locate',
        name: 'Prepare reproduction',
        workerLaunch,
        prompt: `Investigate the reported defect. Clarify ambiguous expected behaviour with the user. Acceptance: ${regression.criterion}. Prepare the regression check. Commit only new or changed test inputs if needed: ${regression.inputs.join(', ')}. Leave implementation unchanged and the checkout clean. Mio runs the check.`
      },
      gate('reproduce', 'Reproduce on baseline', 'fix'),
      {
        id: 'fix',
        name: 'Fix reproduced defect',
        workerLaunch,
        prompt:
          'Fix the reproduced defect in this workspace and commit the candidate. Preserve the regression assertion and fixtures. Leave the checkout clean. Do not push or merge. If a product decision blocks the fix, ask the coordinator to hold the task with the question for the user. Otherwise report the commit.'
      },
      gate('verify-fix', 'Verify candidate commit')
    ],
    edges: [
      { from: 'baseline', to: 'locate' },
      { from: 'locate', to: 'reproduce' },
      { from: 'reproduce', to: 'fix' },
      { from: 'fix', to: 'verify-fix' }
    ]
  })
}
