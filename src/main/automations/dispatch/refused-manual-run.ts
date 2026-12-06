// Record only target_removed refusals; stale caller fences should not add run-history rows.

import type { AutomationRun } from '../../../shared/automations/history/automation-run'
import type { GitHubWorkflowIssue } from '../../../shared/automations/github-workflow-gate'
import type { PipelineNodeOverrides } from '../../../shared/automations/pipeline-node-execution'
import {
  AUTOMATION_OWNER_CONFLICT_CODES,
  AutomationOwnerConflictError
} from '../../../shared/automations/ownership/automation-owner-conflict'

type RefusableAutomationService = {
  runNow: (
    automationId: string,
    issue?: GitHubWorkflowIssue,
    nodeOverrides?: PipelineNodeOverrides,
    initialOnly?: boolean
  ) => Promise<AutomationRun>
  recordRefusedRun: (automationId: string) => void | Promise<void>
}

export async function runAutomationNowFenced(input: {
  fence: () => void
  service: RefusableAutomationService
  automationId: string
  issue?: GitHubWorkflowIssue
  nodeOverrides?: PipelineNodeOverrides
  initialOnly?: boolean
}): Promise<AutomationRun> {
  try {
    input.fence()
  } catch (error) {
    if (
      error instanceof AutomationOwnerConflictError &&
      error.code === AUTOMATION_OWNER_CONFLICT_CODES.targetRemoved
    ) {
      await input.service.recordRefusedRun(input.automationId)
    }
    throw error
  }
  return input.initialOnly
    ? await input.service.runNow(input.automationId, input.issue, input.nodeOverrides, true)
    : await input.service.runNow(input.automationId, input.issue, input.nodeOverrides)
}
