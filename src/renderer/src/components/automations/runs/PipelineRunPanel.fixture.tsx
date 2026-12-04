import { defineFixture } from '../../../component-fixtures/component-fixture'
import { makeRun } from '../automations-page-fixtures'
import { PipelineRunPanel } from './PipelineRunPanel'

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
                { id: 'review', name: 'Review', prompt: 'Review the change and report findings.' },
                { id: 'merge', name: 'Merge', prompt: 'Merge the approved change.' }
              ],
              edges: [
                { from: 'code', to: 'review' },
                { from: 'review', to: 'code', when: 'Changes requested' },
                { from: 'review', to: 'merge', when: 'Approved' }
              ]
            },
            visits: [
              { nodeId: 'code', round: 1, taskId: 'a', parents: [], next: ['review'] },
              { nodeId: 'review', round: 1, taskId: 'b', parents: ['a'], next: ['code'] },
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
              dispatchId: 'dispatch-a',
              taskId: 'a',
              runId: run.orchestrationRunId,
              title: 'Implement',
              state: 'completed',
              host: 'local',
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
  render: () => <PipelineRunPanel run={run} authority={{ kind: 'desktop' }} />
})
