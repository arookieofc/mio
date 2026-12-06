import type {
  PipelineExecution,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { GitHubWorkflowEvidence } from '../../../../../shared/automations/github-workflow-gate'
import { sliceAtCodeUnitLimit } from '../../../../../shared/text/surrogate-safe-text-slice'
import type { OrchestrationDbConnection } from '../orchestration-db'
import { appendPipelineActivity } from '../tasks/pipeline-activity-store'

function githubPreview(
  github: GitHubWorkflowEvidence | undefined
): GitHubWorkflowEvidence | undefined {
  if (github?.kind !== 'checks') {
    return github
  }
  const checks = github.checks
    .filter((check) => check.state === github.state)
    .slice(0, 4)
    .map((check) => ({
      name: sliceAtCodeUnitLimit(check.name, 160),
      state: check.state,
      url: check.url && check.url.length <= 512 ? check.url : undefined
    }))
  return { ...github, checks }
}

export function recordPipelineRouteActivity(
  db: OrchestrationDbConnection,
  runId: string,
  state: PipelineExecution,
  visit: PipelineVisit,
  coordinatorReason?: string
): void {
  const route = visit.routeEvidence!
  const test = visit.test
  appendPipelineActivity(db, runId, visit.taskId, route.at, {
    kind: 'route',
    action: visit.rejected
      ? 'stop'
      : visit.hold
        ? 'wait'
        : route.reason === 'worker-failed'
          ? 'retry'
          : 'advance',
    by: route.by,
    reason: visit.rejected ? state.stopped : (visit.hold ?? coordinatorReason),
    next: visit.next,
    github: githubPreview(visit.github),
    test: test && {
      exitCode: test.exitCode,
      headSha: test.headSha,
      timedOut: test.timedOut,
      error: test.error && sliceAtCodeUnitLimit(test.error, 300)
    }
  })
}
