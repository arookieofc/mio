import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { testMioSessionId } from '../../shared/agent-session/identity/mio-session-address-test-fixture'
import { AutomationPipelineSchema } from '../../shared/automations/automation-pipeline'
import { decideGitHubWorkflowRoute } from '../github/pipeline/github-workflow-decision'
import type { GitHubWorkflowPR } from '../github/pipeline/github-workflow-pr'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import {
  createPipelineTasks,
  routePipelineVisit
} from '../runtime/orchestration/db/pipeline-writer/pipeline-mutations'
import { readPipelineExecution } from '../runtime/orchestration/db/tasks/pipeline-execution'
import { pipelineOutcome } from './automation-pipeline-run'

const example = AutomationPipelineSchema.parse(
  JSON.parse(
    readFileSync(new URL('../../../examples/automations/github-bug.json', import.meta.url), 'utf8')
  )
)
const pipeline = {
  ...example,
  nodes: example.nodes.map(({ testGate: _testGate, ...node }) => ({
    ...node,
    githubGate: node.githubGate && { ...node.githubGate, automatic: undefined }
  }))
}
const runId = 'run_bug'
const owner = testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a01')
const first = '1'.repeat(40)
const repaired = '2'.repeat(40)
const changed = '3'.repeat(40)
const squash = '4'.repeat(40)

function pullRequest(
  sha: string,
  conclusion: string | null,
  options: { merged?: boolean; requiredFailure?: boolean; checkSha?: string } = {}
): GitHubWorkflowPR {
  return {
    url: 'https://github.com/acme/widget/pull/42',
    number: 42,
    baseRefName: 'main',
    headRefOid: sha,
    state: options.merged ? 'MERGED' : 'OPEN',
    isDraft: false,
    mergeCommit: options.merged ? { oid: squash } : null,
    closingIssuesReferences: {
      nodes: [{ number: 17, repository: { nameWithOwner: 'acme/widget' } }]
    },
    commits: {
      nodes: [
        {
          commit: {
            oid: options.checkSha ?? sha,
            statusCheckRollup: {
              contexts: {
                pageInfo: { hasNextPage: false },
                nodes: [
                  {
                    __typename: 'CheckRun',
                    name: 'Changed checks',
                    status: conclusion === null ? 'IN_PROGRESS' : 'COMPLETED',
                    conclusion,
                    detailsUrl: 'https://github.com/acme/widget/actions/runs/51',
                    isRequired: false
                  },
                  ...(options.requiredFailure
                    ? [
                        {
                          __typename: 'StatusContext' as const,
                          context: 'Branch policy',
                          state: 'FAILURE',
                          targetUrl: null,
                          isRequired: true
                        }
                      ]
                    : [])
                ]
              }
            }
          }
        }
      ]
    }
  }
}

it('preserves coordinator-driven CI retries, head checks, and merge recording for saved workflows', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(db, runId, owner, 'Fix issue 17', pipeline, 'Issue 17', undefined, {
      repository: 'acme/widget',
      number: 17
    })
    const read = () => readPipelineExecution(db, runId)!
    const visit = () => read().visits.at(-1)!
    const coordinator = db.getRun(runId)!
    const finishAndRoute = (node: string, next: string, result = 'worker report') => {
      expect(visit().nodeId).toBe(node)
      const id = visit().taskId
      db.updateTaskStatus(id, 'completed', result)
      routePipelineVisit(db, coordinator, id, { next: [next] })
    }
    const verify = (pr: GitHubWorkflowPR) => {
      const current = visit()
      const gate = read().graph.nodes.find(({ id }) => id === current.nodeId)!.githubGate!
      db.updateTaskStatus(current.taskId, 'completed')
      const previous = read().visits.find((item) => current.parents.includes(item.taskId))?.github
      const { route, evidence } = decideGitHubWorkflowRoute(gate, pr, 1234, previous)
      routePipelineVisit(db, coordinator, current.taskId, route, undefined, evidence)
      return evidence
    }

    finishAndRoute('diagnose', 'fix')
    finishAndRoute('fix', 'test')
    finishAndRoute('test', 'pr', 'Tests exited 0')
    finishAndRoute('pr', 'ci', 'PR #42')
    const firstChecks = visit().taskId
    db.updateTaskStatus(firstChecks, 'completed')
    expect(() => routePipelineVisit(db, coordinator, firstChecks, { next: ['review'] })).toThrow(
      'Verify the GitHub gate'
    )
    expect(verify(pullRequest(first, null)).state).toBe('pending')
    expect(visit().taskId).toBe(firstChecks)
    expect(() => verify(pullRequest(first, 'SUCCESS', { checkSha: repaired }))).toThrow(
      'current head'
    )
    expect(verify(pullRequest(first, 'SUCCESS', { requiredFailure: true })).state).toBe('failed')
    expect(visit().nodeId).toBe('fix')
    expect(db.getTask(visit().taskId)?.spec).toContain('Branch policy')
    expect(db.getTask(visit().taskId)?.spec).toContain('Issue 17')

    finishAndRoute('fix', 'test')
    finishAndRoute('test', 'pr', 'Tests exited 0')
    finishAndRoute('pr', 'ci', 'PR #42')
    expect(verify(pullRequest(repaired, 'SUCCESS')).state).toBe('passed')
    expect(visit().nodeId).toBe('review')
    expect(verify(pullRequest(repaired, 'SUCCESS')).state).toBe('pending')
    expect(pipelineOutcome(db, runId)).toBeNull()
    expect(verify(pullRequest(changed, 'SUCCESS')).state).toBe('changed')

    expect(visit().nodeId).toBe('ci')
    expect(verify(pullRequest(changed, 'SUCCESS')).state).toBe('passed')
    expect(verify(pullRequest(changed, 'SUCCESS', { merged: true }))).toMatchObject({
      state: 'merged',
      headSha: changed,
      mergeSha: squash
    })
    expect(visit().nodeId).toBe('done')
    db.updateTaskStatus(visit().taskId, 'completed', 'Issue 17 shipped')
    expect(pipelineOutcome(db, runId)?.status).toBe('completed')
    expect(read().visits.filter((item) => item.nodeId === 'fix')).toHaveLength(2)
    expect(read().visits.some((item) => item.github?.state === 'merged')).toBe(true)
  } finally {
    db.close()
  }
})

it('requires a runtime report before a configured test can advance', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(db, runId, owner, 'Fix issue 17', example, 'Issue 17', undefined, {
      repository: 'acme/widget',
      number: 17
    })
    const latest = () => readPipelineExecution(db, runId)!.visits.at(-1)!
    const coordinator = db.getRun(runId)!
    for (const next of ['fix', 'test']) {
      const { taskId } = latest()
      db.updateTaskStatus(taskId, 'completed')
      routePipelineVisit(db, coordinator, taskId, { next: [next] })
    }
    const { taskId } = latest()
    expect(() => db.updateTaskStatus(taskId, 'completed', 'Tests passed')).toThrow('managed by Mio')
    expect(() => routePipelineVisit(db, coordinator, taskId, { next: ['pr'] })).toThrow(
      'managed by Mio'
    )
    expect(latest()).toMatchObject({ taskId, nodeId: 'test' })
    expect(db.getTask(taskId)?.status).toBe('ready')
  } finally {
    db.close()
  }
})
