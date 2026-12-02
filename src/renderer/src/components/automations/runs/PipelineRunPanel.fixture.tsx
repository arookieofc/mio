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
          tasks: [
            { id: 'a', task_title: 'Read issue', status: 'completed', deps: '[]' },
            { id: 'b', task_title: 'Review findings', status: 'dispatched', deps: '["a"]' },
            { id: 'c', task_title: 'Publish summary', status: 'pending', deps: '["b"]' }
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
              title: 'Read issue',
              state: 'completed',
              host: 'local',
              chatSessionId: 'test-reader',
              worktreeId: run.workspaceId
            },
            {
              dispatchId: 'dispatch-b',
              taskId: 'b',
              runId: run.orchestrationRunId,
              title: 'Review findings',
              state: 'working',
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
