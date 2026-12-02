import { expect, it } from 'vitest'
import { testOrcaSessionId } from '../../shared/agent-session/identity/orca-session-address-test-fixture'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { createPipelineTasks, observePipeline, pipelineOutcome } from './automation-pipeline-run'

it('binds one atomic graph to its coordinator and completes only after the dependent task settles', async () => {
  const db = new OrchestrationDb(':memory:')
  const coordinator = testOrcaSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a01')
  const runId = 'run_deadbeef0001'
  const pipeline = {
    nodes: [
      { id: 'review', prompt: 'Review the findings', dependsOn: ['read'] },
      { id: 'read', prompt: 'Read the issue' }
    ]
  }
  try {
    expect(() =>
      createPipelineTasks(
        db,
        runId,
        coordinator,
        'Issue triage',
        {
          nodes: [
            { id: 'a', prompt: 'A', dependsOn: ['b'] },
            { id: 'b', prompt: 'B', dependsOn: ['a'] }
          ]
        },
        ''
      )
    ).toThrow('cycle')
    expect(db.getRun(runId)).toBeUndefined()
    createPipelineTasks(db, runId, coordinator, 'Issue triage', pipeline, 'Issue 42')
    createPipelineTasks(db, runId, coordinator, 'Issue triage', pipeline, 'Issue 42')
    expect(db.getRun(runId)?.coordinator_orca_session_id).toBe(coordinator)
    const tasks = db.listTasks({ runId })
    const first = tasks.find((task) => task.task_title === 'read')
    const second = tasks.find((task) => task.task_title === 'review')
    expect(db.listTasks({ runId })).toHaveLength(2)
    expect(first).toMatchObject({
      task_title: 'read',
      spec: 'Read the issue\n\nIssue 42',
      status: 'ready'
    })
    expect(second).toMatchObject({
      task_title: 'review',
      deps: JSON.stringify([first!.id]),
      status: 'pending'
    })
    const dispatch = (taskId: string, session: string) =>
      db.createDispatchContext({
        taskId,
        assigneeHandle: `orca_session_id:${session}`,
        creator: { kind: 'session', orcaSessionId: coordinator },
        maxDepth: 1
      })
    const triageSession = '85754906-fca3-41ba-aaba-8e9030081d2e'
    const reviewSession = '56c58522-4c49-49d6-9444-17cf323a0989'
    expect(dispatch(first!.id, triageSession).assignee_orca_session_id).toBe(triageSession)
    db.updateTaskStatus(first!.id, 'completed', 'Found duplicate')
    expect(db.getTask(second!.id)?.status).toBe('ready')
    expect(pipelineOutcome(db, runId)).toBeNull()
    const completion = observePipeline(db, runId, new AbortController().signal)
    expect(dispatch(second!.id, reviewSession).assignee_orca_session_id).toBe(reviewSession)
    db.updateTaskStatus(second!.id, 'completed', 'Confirmed')
    const result = await completion
    expect(result.status).toBe('completed')
    expect(result.outputSnapshot?.content.split('\n').sort()).toEqual([
      'read: Found duplicate',
      'review: Confirmed'
    ])
  } finally {
    db.close()
  }
})
