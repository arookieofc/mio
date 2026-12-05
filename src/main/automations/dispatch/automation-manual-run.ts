import type { GitHubWorkflowIssue } from '../../../shared/automations/github-workflow-gate'
import { workflowAcceptsIssue } from '../../../shared/automations/workflow-issue-selection'
import type { Automation } from '../../../shared/automations/automation-definition'
import type { AutomationRun } from '../../../shared/automations/history/automation-run'
import type { Store } from '../../persistence/loading-store/store'
import { activeGitHubWorkflowRun, latestAutomationEvent } from '../automation-trigger-runs'
import {
  captureLegacyRunTarget,
  resolveAutomationRunTarget,
  type AutomationRunTargetResult
} from '../ownership/run-target-resolution'
import type { AutomationRunWriter } from '../run-history/run-writer'

export async function createManualAutomationRun({
  store,
  runs,
  automationId,
  issue,
  allowRemoteHostScheduling,
  launch
}: {
  store: Store
  runs: AutomationRunWriter
  automationId: string
  issue?: GitHubWorkflowIssue
  allowRemoteHostScheduling: boolean
  launch(automation: Automation, run: AutomationRun, target: AutomationRunTargetResult): void
}): Promise<AutomationRun> {
  const listed = store.listAutomations().find((entry) => entry.id === automationId)
  if (!listed) {
    throw new Error('Automation not found.')
  }
  if (issue) {
    if (!workflowAcceptsIssue(listed, issue)) {
      throw new Error('This workflow is not configured for the selected GitHub issue repository.')
    }
    const current = activeGitHubWorkflowRun(store.listAutomationRuns(automationId), issue)
    if (current) {
      return current
    }
  }
  const automation = captureLegacyRunTarget(store, listed, allowRemoteHostScheduling)
  const target = resolveAutomationRunTarget(store, automation, { allowRemoteHostScheduling })
  const event = issue ? undefined : latestAutomationEvent(store, automation)
  const run = await runs.createRun(automation, Date.now(), 'manual', event, undefined, issue)
  // The durable pending row is the acknowledgement; launch owns everything after it.
  launch(automation, run, target)
  return run
}
