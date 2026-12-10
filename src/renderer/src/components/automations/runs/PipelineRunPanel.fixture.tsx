import { defineFixture } from '../../../component-fixtures/component-fixture'
import { makeRun } from '../automations-page-fixtures'
import { PipelineRunPanel } from './PipelineRunPanel'
import type { GitHubWorkflowEvidence } from '../../../../../shared/automations/github-workflow-gate'
import type { PipelineActivityPage } from '../../../../../shared/automations/pipeline-activity'

const NOW = Date.parse('2026-12-05T10:15:00Z')
const ciFailure: GitHubWorkflowEvidence = {
  kind: 'checks',
  state: 'failed',
  number: 4364,
  base: 'main',
  headSha: 'f63f8a610df0ec71b0cd7ad17f5b1f908393eeff',
  url: 'https://github.com/unixwin/rubash/pull/4364',
  observedAt: NOW - 120_000,
  checks: [
    {
      name: 'Regression pin stem census',
      state: 'failed',
      url: 'https://github.com/unixwin/rubash/actions/runs/47103253273/job/144242216098'
    }
  ]
}
const testEvidence = {
  command: 'cargo test',
  exitCode: 0,
  timedOut: false,
  durationMs: 1500,
  stdout: 'Test passed',
  stderr: '',
  stdoutTruncated: false,
  stderrTruncated: false,
  error: null,
  startedAt: NOW - 180_000,
  completedAt: NOW - 178_500,
  headSha: ciFailure.headSha
}
const activity: PipelineActivityPage = {
  before: 2,
  events: [
    {
      sequence: 4,
      taskId: 'c',
      at: NOW - 60_000,
      kind: 'task',
      status: 'dispatched',
      dispatchId: 'dispatch-c'
    },
    {
      sequence: 3,
      taskId: 'b',
      at: NOW - 120_000,
      kind: 'route',
      action: 'advance',
      by: 'mio',
      next: ['code'],
      github: ciFailure
    },
    {
      sequence: 2,
      taskId: 'b',
      at: NOW - 180_000,
      kind: 'route',
      action: 'wait',
      by: 'mio',
      github: { ...ciFailure, state: 'pending', observedAt: NOW - 180_000, checks: [] }
    }
  ]
}

const run = makeRun({
  id: 'workflow-run',
  orchestrationRunId: 'run_12ab34cd56ef',
  sessionKind: 'chat',
  chatSessionId: 'test-coordinator',
  workspaceId: 'folder:triage',
  status: 'dispatched',
  coordinatorTurnCompletedAt: 12
})

export const reviewing = defineFixture({
  width: 680,
  setup: () => {
    const call = window.api.runtime.call
    window.api.runtime.call = async (request) => {
      const answer = (result: unknown) => ({
        id: 'fixture',
        ok: true as const,
        _meta: { runtimeId: 'fixture' },
        result
      })
      if (request.method === 'orchestration.pipelineActivity') {
        const { params } = request
        const earlier = params && typeof params === 'object' && 'before' in params
        return answer(
          earlier
            ? {
                before: null,
                events: [
                  { sequence: 1, taskId: 'a', at: NOW - 240_000, kind: 'task', status: 'completed' }
                ]
              }
            : activity
        )
      }
      if (request.method === 'agentSession.history') {
        return answer({
          ok: true,
          page: {
            hasOlder: false,
            window: { oldest: null },
            items: [
              {
                itemId: 'tool',
                sequence: 1,
                revision: 1,
                observedAt: NOW - 240_000,
                body: {
                  kind: 'tool-call',
                  name: 'Read',
                  state: 'completed',
                  input: { file_path: 'src/checks.ts' }
                }
              },
              {
                itemId: 'shell',
                sequence: 2,
                revision: 1,
                observedAt: NOW - 235_000,
                body: {
                  kind: 'tool-call',
                  name: 'Read',
                  state: 'completed',
                  input: {
                    command: 'cat src/untracked-read.ts',
                    file_path: 'src/untracked-read.ts'
                  }
                }
              },
              {
                itemId: 'after-test',
                sequence: 4,
                revision: 1,
                observedAt: NOW - 100_000,
                body: {
                  kind: 'tool-call',
                  name: 'Read',
                  state: 'completed',
                  input: { file_path: 'src/later.ts' }
                }
              },
              {
                itemId: 'approval',
                sequence: 2,
                revision: 1,
                observedAt: NOW - 230_000,
                body: {
                  kind: 'approval',
                  title: 'Run the checks',
                  resolution: { state: 'resolved' }
                }
              }
            ]
          }
        })
      }
      if (request.method === 'orchestration.taskList') {
        return answer({
          pipeline: {
            graph: {
              entry: ['code'],
              maxSteps: 12,
              nodes: [
                {
                  id: 'code',
                  name: 'Implement',
                  prompt: 'Implement the change and address review feedback.'
                },
                { id: 'test', name: 'Test', prompt: 'Run tests.' },
                { id: 'review', name: 'CI', prompt: 'Check GitHub CI.' },
                { id: 'merge', name: 'Merge', prompt: 'Merge the approved change.' }
              ],
              edges: [
                { from: 'code', to: 'test' },
                { from: 'test', to: 'review' },
                { from: 'review', to: 'code', when: 'Checks fail' },
                { from: 'review', to: 'merge', when: 'Checks pass' }
              ]
            },
            visits: [
              { nodeId: 'code', round: 1, taskId: 'a', parents: [], next: ['test'] },
              {
                nodeId: 'test',
                round: 1,
                taskId: 'tested',
                parents: ['a'],
                next: ['review'],
                test: testEvidence
              },
              {
                nodeId: 'review',
                round: 1,
                taskId: 'b',
                parents: ['tested'],
                next: ['code'],
                github: ciFailure
              },
              { nodeId: 'code', round: 2, taskId: 'c', parents: ['b'] }
            ]
          },
          tasks: [
            {
              id: 'a',
              task_title: 'Implement · 1',
              status: 'completed',
              deps: '[]',
              dispatch_id: 'dispatch-a'
            },
            { id: 'tested', task_title: 'Test · 1', status: 'completed', deps: '[]' },
            {
              id: 'b',
              task_title: 'Review · 1',
              status: 'completed',
              deps: '[]',
              dispatch_id: 'dispatch-b'
            },
            {
              id: 'c',
              task_title: 'Implement · 2',
              status: 'dispatched',
              deps: '[]',
              dispatch_id: 'dispatch-c'
            }
          ]
        })
      }
      if (request.method === 'orchestration.sessionWorkers') {
        return answer({
          workers: [
            {
              dispatchId: 'dispatch-c',
              taskId: 'c',
              runId: run.orchestrationRunId,
              title: 'Implement',
              agent: 'codex',
              state: 'working',
              activity: 'working',
              liveness: 'live',
              startedAt: NOW - 60_000,
              host: 'local',
              chatSessionId: 'test-fix',
              worktreeId: run.workspaceId,
              progressNote: 'Comparing the failed check with the tested commit.'
            },
            {
              dispatchId: 'dispatch-a',
              taskId: 'a',
              runId: run.orchestrationRunId,
              title: 'Implement',
              state: 'completed',
              host: 'local',
              startedAt: NOW - 300_000,
              settledAt: NOW - 200_000,
              chatSessionId: 'test-reader',
              worktreeId: run.workspaceId
            },
            {
              dispatchId: 'dispatch-b',
              taskId: 'b',
              runId: run.orchestrationRunId,
              title: 'Review',
              state: 'completed',
              host: 'local',
              chatSessionId: 'test-reviewer',
              worktreeId: run.workspaceId
            }
          ],
          workerNotices: true
        })
      }
      return call(request)
    }
  },
  render: () => (
    <PipelineRunPanel run={run} runs={[run]} authority={{ kind: 'desktop' }} now={NOW} />
  )
})
