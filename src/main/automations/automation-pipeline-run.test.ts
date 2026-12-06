import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { formatMioSessionAddress } from '../../shared/agent-session/identity/mio-session-address'
import { testMioSessionId } from '../../shared/agent-session/identity/mio-session-address-test-fixture'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import { claimTaskForStart } from '../runtime/orchestration/db/tasks/task-start-claim'
import {
  createPipelineTasks,
  routePipelineVisit as routeVisit
} from '../runtime/orchestration/db/pipeline-writer/pipeline-mutations'
import type { PipelineRoute } from '../runtime/orchestration/db/pipeline-writer/pipeline-writer-protocol'
import { readPipelineActivity } from '../runtime/orchestration/db/tasks/pipeline-activity-store'
import { readPipelineExecution } from '../runtime/orchestration/db/tasks/pipeline-execution'
import { pendingCoordinatorVisits } from './observation/restore-pipeline-coordinator'
import { observePipeline, pipelineOutcome } from './automation-pipeline-run'

const coordinator = testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a01')
const run = 'run_deadbeef0001'
const graph = {
  entry: 'code',
  nodes: [
    { id: 'code', prompt: 'Implement' },
    { id: 'review', prompt: 'Review' },
    { id: 'merge', prompt: 'Merge' }
  ],
  edges: [
    { from: 'code', to: 'review' },
    { from: 'review', to: 'code', when: 'Changes requested' },
    { from: 'review', to: 'merge', when: 'Approved' }
  ]
}

function routePipelineVisit(
  db: OrchestrationDb,
  runId: string,
  taskId: string,
  decision: PipelineRoute
) {
  return routeVisit(db, db.getRun(runId)!, taskId, decision)
}

it('restores held and active loop visits from SQLite and routes each report exactly once', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'mio-workflow-loop-'))
  const path = join(directory, 'orchestration.sqlite')
  let db = new OrchestrationDb(path)
  const visits = () => readPipelineExecution(db, run)!.visits
  const complete = (step: number, session: string, report: string) => {
    const { taskId } = visits()[step]!
    db.createDispatchContext({
      taskId,
      assigneeHandle: formatMioSessionAddress(testMioSessionId(session)),
      creator: { kind: 'session', mioSessionId: coordinator },
      maxDepth: 1
    })
    db.updateTaskStatus(taskId, 'completed', report)
    return taskId
  }
  try {
    expect(() =>
      createPipelineTasks(db, run, coordinator, 'Build', { ...graph, entry: undefined }, '')
    ).toThrow('entry')
    expect(db.getRun(run)).toBeUndefined()
    createPipelineTasks(db, run, coordinator, 'Build', graph, 'Issue 42')
    createPipelineTasks(db, run, coordinator, 'Build', graph, 'Issue 42')
    expect(visits().map((visit) => visit.nodeId)).toEqual(['code'])
    const code = complete(0, '85754906-fca3-41ba-aaba-8e9030081d2e', 'Implemented')
    expect(() => routePipelineVisit(db, run, code, { next: ['merge'] })).toThrow('outgoing')
    routePipelineVisit(db, run, code, { next: ['review'] })
    const review = complete(1, '56c58522-4c49-49d6-9444-17cf323a0989', 'Missing validation')
    routePipelineVisit(db, run, review, { hold: 'Approve another round?' })
    routePipelineVisit(db, run, review, { hold: 'Approve another round?' })
    expect(pipelineOutcome(db, run)).toBeNull()
    db.close()
    db = new OrchestrationDb(path)
    expect(pendingCoordinatorVisits(db, run)).toEqual([])
    expect(visits()[1]?.hold).toBe('Approve another round?')
    routePipelineVisit(db, run, review, {
      next: ['code'],
      reason: 'Review found missing validation'
    })
    db.close()
    db = new OrchestrationDb(path)
    routePipelineVisit(db, run, review, { next: ['code'] })
    expect(() => routePipelineVisit(db, run, review, { next: ['merge'] })).toThrow(
      'different route'
    )
    const { events } = readPipelineActivity(db, { runId: run })
    expect(
      events.filter((event) => event.kind === 'route' && event.taskId === review)
    ).toMatchObject([
      {
        action: 'advance',
        by: 'coordinator',
        reason: 'Review found missing validation',
        next: ['code']
      },
      { action: 'wait', by: 'coordinator', reason: 'Approve another round?' }
    ])
    expect(events.filter((event) => event.kind === 'task' && event.taskId === code)).toMatchObject([
      { status: 'completed', dispatchId: db.getDispatchContext(code)?.id },
      { status: 'dispatched', dispatchId: db.getDispatchContext(code)?.id }
    ])
    expect(visits().map(({ nodeId, round }) => [nodeId, round])).toEqual([
      ['code', 1],
      ['review', 1],
      ['code', 2]
    ])
    const second = visits()[2]!
    expect(pendingCoordinatorVisits(db, run)).toEqual([second.taskId])
    expect(() => db.updateTaskStatus(code, 'ready')).toThrow('settled workflow visit')
    expect(second.parents).toEqual([review])
    expect(db.getTask(second.taskId)).toMatchObject({ status: 'ready', deps: '[]' })
    expect(db.getTask(second.taskId)?.spec).toContain('Missing validation')
    complete(2, '3ef2f656-eefc-41e8-8a85-e6687ef4fb22', 'Fixed')
    expect(db.getDispatchContext(second.taskId)?.assignee_mio_session_id).toBe(
      '3ef2f656-eefc-41e8-8a85-e6687ef4fb22'
    )
    expect(db.getDispatchContext(code)?.assignee_mio_session_id).toBe(
      '85754906-fca3-41ba-aaba-8e9030081d2e'
    )
    routePipelineVisit(db, run, second.taskId, { next: ['review'] })
    const approved = complete(3, 'ea38f28e-ced7-4c88-9530-f4045aa782ba', 'Approved')
    routePipelineVisit(db, run, approved, { next: ['merge'] })
    const result = observePipeline(db, run, new AbortController().signal)
    complete(4, 'dc3d9786-3dbf-4dd6-8cd9-8c90173f8349', 'Merged')
    expect((await result).status).toBe('completed')
    expect(visits().map(({ nodeId, round }) => [nodeId, round])).toEqual([
      ['code', 1],
      ['review', 1],
      ['code', 2],
      ['review', 2],
      ['merge', 1]
    ])
  } finally {
    db.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

it('keeps a worker retry in the same run and does not create a second attempt on replay', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(
      db,
      run,
      coordinator,
      'Diagnose',
      {
        nodes: [{ id: 'diagnose', prompt: 'Read the report', workerAttempts: 2 }]
      },
      ''
    )
    const visits = () => readPipelineExecution(db, run)!.visits
    const first = visits()[0]!
    db.updateTaskStatus(first.taskId, 'failed', 'Worker disconnected')
    expect(pipelineOutcome(db, run)).toBeNull()
    routePipelineVisit(db, run, first.taskId, { retryWorker: true })
    routePipelineVisit(db, run, first.taskId, { retryWorker: true })
    const retry = visits()[1]!
    expect(visits()).toHaveLength(2)
    expect(retry).toMatchObject({
      nodeId: 'diagnose',
      round: 2,
      retryAttempt: 2,
      parents: [first.taskId]
    })
    expect(pendingCoordinatorVisits(db, run)).toEqual([retry.taskId])
    expect(db.getTask(first.taskId)?.status).toBe('failed')
    db.updateTaskStatus(retry.taskId, 'completed', 'Diagnosis found')
    expect(pipelineOutcome(db, run)?.status).toBe('completed')
  } finally {
    db.close()
  }
})

it('cuts a pure self-loop at its exact budget even if its final routing call is replayed', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(
      db,
      run,
      coordinator,
      'Retest',
      {
        entry: 'test',
        maxSteps: 3,
        nodes: [{ id: 'test', prompt: 'Test again' }],
        edges: [{ from: 'test', to: 'test', when: 'Flaky result' }]
      },
      ''
    )
    for (const round of [1, 2, 3]) {
      const visit = readPipelineExecution(db, run)!.visits.at(-1)!
      expect(visit.round).toBe(round)
      db.updateTaskStatus(visit.taskId, 'completed', 'Needs another try')
      routePipelineVisit(db, run, visit.taskId, { next: ['test'] })
      routePipelineVisit(db, run, visit.taskId, { next: ['test'] })
    }
    expect(readPipelineExecution(db, run)!.visits.map((visit) => visit.round)).toEqual([1, 2, 3])
    expect(pipelineOutcome(db, run)?.status).toBe('dispatch_failed')
    expect(pendingCoordinatorVisits(db, run)).toEqual([])
  } finally {
    db.close()
  }
})

it('refuses an entire fork at the visit limit and fences queued starts', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(
      db,
      run,
      coordinator,
      'Budget',
      { ...graph, entry: ['review', 'code'], maxSteps: 3 },
      ''
    )
    const [review, code] = readPipelineExecution(db, run)!.visits
    db.updateTaskStatus(review!.taskId, 'completed')
    routePipelineVisit(db, run, review!.taskId, { next: ['code', 'merge'] })
    expect(db.listTasks({ runId: run })).toHaveLength(2)
    expect(pipelineOutcome(db, run)).toMatchObject({
      status: 'dispatch_failed',
      error: expect.stringContaining('limit of 3')
    })
    expect(() => claimTaskForStart(db, db.getTask(code!.taskId)!, {})).toThrow('limit of 3')
  } finally {
    db.close()
  }
})

it('joins legacy dependencies only after both parallel branches report', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    createPipelineTasks(
      db,
      run,
      coordinator,
      'Join',
      {
        nodes: [
          { id: 'start', prompt: 'Start' },
          { id: 'a', prompt: 'A', dependsOn: ['start'] },
          { id: 'b', prompt: 'B', dependsOn: ['start'] },
          { id: 'end', prompt: 'End', dependsOn: ['a', 'b'] }
        ]
      },
      ''
    )
    const visits = () => readPipelineExecution(db, run)!.visits
    const route = (step: number, next: string[]) => {
      const { taskId } = visits()[step]!
      db.updateTaskStatus(taskId, 'completed')
      routePipelineVisit(db, run, taskId, { next })
    }
    route(0, ['b', 'a'])
    route(2, ['end'])
    expect(visits().map((v) => v.nodeId)).toEqual(['start', 'a', 'b'])
    route(1, ['end'])
    expect(visits()[3]?.parents).toEqual([visits()[1]!.taskId, visits()[2]!.taskId])
    db.updateTaskStatus(visits()[3]!.taskId, 'failed', 'Could not finish')
    expect(pipelineOutcome(db, run)?.status).toBe('dispatch_failed')
  } finally {
    db.close()
  }
})
