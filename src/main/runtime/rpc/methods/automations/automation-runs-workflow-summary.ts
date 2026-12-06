import type { AutomationRunsPage } from '../../../../../shared/automations/history/automation-run'
import { orchestrationReader } from '../../../orchestration/db/reader-worker/orchestration-reader-client'
import type { RpcContext } from '../../core'

/** Join a page's already-authorized run IDs to the host's workflow state in one read. */
export async function addWorkflowSummaries(
  page: AutomationRunsPage,
  runtime: RpcContext['runtime']
): Promise<AutomationRunsPage> {
  const runs = page.runs.flatMap((run) =>
    run.orchestrationRunId ? [{ id: run.orchestrationRunId, status: run.status }] : []
  )
  if (runs.length === 0) {
    return page
  }
  const summaries = await orchestrationReader().read(
    runtime.getOrchestrationDb(),
    'pipelineRunSummaries',
    runs
  )
  return {
    ...page,
    runs: page.runs.map((run) => {
      const workflowSummary = run.orchestrationRunId && summaries.get(run.orchestrationRunId)
      return workflowSummary ? { ...run, workflowSummary } : run
    })
  }
}
