import { isDeepStrictEqual } from 'node:util'
import type {
  PipelineExecution,
  PipelineVisit
} from '../../../shared/automations/automation-pipeline'
import type { GitHubWorkflowGate } from '../../../shared/automations/github-workflow-gate'
import { didAutomationPrecheckPass } from '../../../shared/automations/launch/automation-precheck'
import { errorMessage } from '../../../shared/errors/error-message'
import { findGitHubWorkflowPR } from '../../github/pipeline/find-github-workflow-pr'
import {
  decideGitHubWorkflowRoute,
  type GitHubWorkflowDecision
} from '../../github/pipeline/github-workflow-decision'
import { readGitHubWorkflowPR } from '../../github/pipeline/github-workflow-pr'

function testedHead(state: PipelineExecution, visit: PipelineVisit): string | undefined {
  const byId = new Map(state.visits.map((item) => [item.taskId, item]))
  const inputs = new Set(visit.parents)
  // Take the closest test results per incoming path. Refuse to choose between distinct commits.
  const heads = new Set<string>()
  for (const id of inputs) {
    const input = byId.get(id)
    if (input?.test) {
      if (input.test.headSha && didAutomationPrecheckPass(input.test)) {
        heads.add(input.test.headSha)
      }
    } else {
      input?.parents.forEach((parent) => inputs.add(parent))
    }
  }
  return heads.size === 1 ? heads.values().next().value : undefined
}

export async function executePipelineGitHubGate(
  state: PipelineExecution,
  visit: PipelineVisit,
  gate: GitHubWorkflowGate,
  signal: AbortSignal
): Promise<GitHubWorkflowDecision | { route: { hold: string }; evidence?: undefined }> {
  const issue = state.graph.githubIssue
  if (!issue) {
    throw new Error('This workflow has no originating GitHub issue.')
  }
  const parents = state.visits.filter((item) => visit.parents.includes(item.taskId))
  const approved = parents.find(
    (item) => item.github?.kind === 'checks' && item.github.state === 'passed'
  )?.github
  const changed = parents.find(
    (item) => item.github?.kind === 'merge' && item.github.state === 'changed'
  )?.github
  const head = gate.kind === 'checks' && !changed ? testedHead(state, visit) : undefined
  if (gate.kind === 'checks' && !changed && !head) {
    throw new Error('This GitHub gate needs an upstream passing test gate for one commit.')
  }
  if (gate.kind === 'merge' && !approved) {
    throw new Error('This merge gate needs an immediately preceding passing GitHub checks gate.')
  }
  try {
    const bound = state.visits.find((item) => item.github)?.github?.number
    const number =
      bound ??
      (head && gate.kind === 'checks'
        ? await findGitHubWorkflowPR(issue, head, gate.base, signal)
        : undefined)
    if (!number) {
      return {
        route: {
          hold: 'Waiting for an open pull request that links the issue and contains the tested commit.'
        }
      }
    }
    const pr = await readGitHubWorkflowPR(issue, number, signal)
    if (head && head !== pr.headRefOid) {
      return { route: { hold: 'Waiting for the tested commit to reach the bound pull request.' } }
    }
    return decideGitHubWorkflowRoute(gate, pr, Date.now(), approved)
  } catch (error) {
    signal.throwIfAborted()
    return {
      route: { hold: `GitHub verification will retry: ${errorMessage(error).slice(0, 500)}` }
    }
  }
}

export function samePipelineGitHubHold(
  visit: PipelineVisit,
  decision: Awaited<ReturnType<typeof executePipelineGitHubGate>>
): boolean {
  if (!('hold' in decision.route) || decision.route.hold !== visit.hold) {
    return false
  }
  const comparable = (value: PipelineVisit['github']) => value && { ...value, observedAt: 0 }
  return (
    isDeepStrictEqual(comparable(decision.evidence), comparable(visit.github)) || !decision.evidence
  )
}
