import { decideGitHubWorkflowRoute } from '../../../../github/pipeline/github-workflow-decision'
import { readGitHubWorkflowPR } from '../../../../github/pipeline/github-workflow-pr'
import type { OrchestrationDb } from '../orchestration-db'
import { routePipelineVisit } from '../pipeline-writer/pipeline-writer-client'
import type {
  PipelineCoordinator,
  PipelineRouteResult
} from '../pipeline-writer/pipeline-writer-protocol'
import { readPipelineExecution } from './pipeline-execution'

export async function verifyPipelineGitHubGate(
  db: OrchestrationDb,
  run: PipelineCoordinator,
  taskId: string,
  requestedPR: number | undefined
): Promise<PipelineRouteResult> {
  const state = readPipelineExecution(db, run.id)
  const issue = state?.graph.githubIssue
  const visit = state?.visits.find((item) => item.taskId === taskId)
  const gate = state?.graph.nodes.find((item) => item.id === visit?.nodeId)?.githubGate
  const task = db.getTask(taskId)
  if (!state || !visit || !issue || !gate || task?.run_id !== run.id) {
    throw new Error('This visit has no GitHub workflow gate.')
  }
  if (gate.automatic) {
    throw new Error('Mio checks this GitHub gate automatically.')
  }
  if (task.status !== 'completed') {
    throw new Error('Verify the GitHub gate after its worker completes.')
  }
  const recorded = visit.rejected ?? visit.next
  if (recorded) {
    if (requestedPR !== undefined && requestedPR !== visit.github?.number) {
      throw new Error('This visit already checked a different pull request.')
    }
    return { task, stopped: state.stopped, github: visit.github }
  }

  const bound = state.visits.find((item) => item.github)?.github?.number
  if (bound !== undefined && requestedPR !== undefined && bound !== requestedPR) {
    throw new Error('This workflow is already bound to a different pull request.')
  }
  const number = bound ?? requestedPR
  if (!number) {
    throw new Error('Provide the linked pull request number with --pr.')
  }
  const approved =
    gate.kind === 'merge'
      ? state.visits.find(
          (item) =>
            visit.parents.includes(item.taskId) &&
            item.github?.kind === 'checks' &&
            item.github.state === 'passed'
        )?.github
      : undefined
  if (gate.kind === 'merge' && !approved) {
    throw new Error('This merge visit must follow a passing GitHub checks visit.')
  }
  const pr = await readGitHubWorkflowPR(issue, number)
  const { route, evidence } = decideGitHubWorkflowRoute(gate, pr, Date.now(), approved)
  return routePipelineVisit(db, run, taskId, route, evidence)
}
