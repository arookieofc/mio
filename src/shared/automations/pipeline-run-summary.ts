import type { PipelineExecution, PipelineVisit } from './automation-pipeline'

export type PipelineDecisionKind = 'review' | 'ready-pr' | 'input' | 'stopped' | 'approval'

export type PipelineRunSummary = {
  issueUrl?: string
  pullRequestUrl?: string
  commits: string[]
  decision?: { kind: PipelineDecisionKind; taskId?: string; node?: string; expiresAt?: number }
}

export function activeWorkflowDecision(summary: PipelineRunSummary | undefined, now: number) {
  const decision = summary?.decision
  return decision?.expiresAt !== undefined && decision.expiresAt <= now ? undefined : decision
}

export function pendingPipelineDecision(visit: PipelineVisit): PipelineDecisionKind | undefined {
  if (visit.next || visit.rejected || !visit.hold) {
    return undefined
  }
  if (visit.github?.kind === 'merge' && visit.github.state === 'pending') {
    return 'review'
  }
  if (visit.github?.kind === 'checks' && visit.github.state === 'pending') {
    return visit.github.waitingFor === 'draft' ||
      visit.hold === 'Mark the pull request ready for review.'
      ? 'ready-pr'
      : undefined
  }
  if (visit.routeEvidence?.by !== 'mio' && !visit.awaitingGitHubChecks) {
    return 'input'
  }
  return undefined
}

export function summarizePipelineRun(state: PipelineExecution, status: string): PipelineRunSummary {
  const issue = state.graph.githubIssue
  const commits = new Set<string>()
  let pullRequestUrl: string | undefined
  let decision: PipelineRunSummary['decision'] =
    status === 'dispatch_failed' || state.stopped ? { kind: 'stopped' } : undefined
  for (const visit of state.visits) {
    if (visit.test?.headSha) {
      commits.add(visit.test.headSha)
    }
    if (visit.test?.commitSha) {
      commits.add(visit.test.commitSha)
    }
    if (visit.github) {
      pullRequestUrl = visit.github.url
      commits.add(visit.github.headSha)
      if (visit.github.kind === 'merge' && visit.github.state === 'merged') {
        commits.add(visit.github.mergeSha)
      }
    }
    const kind = status === 'dispatched' && !decision ? pendingPipelineDecision(visit) : undefined
    if (kind) {
      const node = state.graph.nodes.find((item) => item.id === visit.nodeId)
      decision = { kind, taskId: visit.taskId, node: node?.name ?? visit.nodeId }
    }
  }
  return {
    issueUrl: issue && `https://github.com/${issue.repository}/issues/${issue.number}`,
    pullRequestUrl,
    commits: [...commits],
    decision
  }
}
