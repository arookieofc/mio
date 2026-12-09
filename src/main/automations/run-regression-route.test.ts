import { expect, it } from 'vitest'
import { formatMioSessionAddress } from '../../shared/agent-session/identity/mio-session-address'
import { testMioSessionId } from '../../shared/agent-session/identity/mio-session-address-test-fixture'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import {
  createPipelineTasks,
  routePipelineVisit
} from '../runtime/orchestration/db/pipeline-writer/pipeline-mutations'
import { readPipelineExecution } from '../runtime/orchestration/db/tasks/pipeline-execution'

it('binds a prepared check atomically and keeps the original criterion on a routing retry', () => {
  const db = new OrchestrationDb(':memory:')
  const runId = 'run_deadbeef2001'
  const owner = testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a21')
  try {
    createPipelineTasks(
      db,
      runId,
      owner,
      'Round fractional cents once',
      {
        entry: 'prepare',
        nodes: [
          { id: 'prepare', prompt: 'Prepare a check' },
          {
            id: 'red',
            prompt: 'Reproduce',
            testGate: {
              workingTree: true,
              operation: 'reproduce',
              command: 'Reproduce',
              regression: 'from-run',
              projectVerify: 'npm test',
              timeoutSeconds: 30
            }
          }
        ],
        edges: [{ from: 'prepare', to: 'red' }]
      },
      ''
    )
    const run = db.getRun(runId)!
    const visits = () => readPipelineExecution(db, runId)!.visits
    const taskId = visits()[0]!.taskId
    db.createDispatchContext({
      taskId,
      assigneeHandle: formatMioSessionAddress(
        testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a22')
      ),
      creator: { kind: 'session', mioSessionId: owner },
      maxDepth: 1
    })
    db.updateTaskStatus(taskId, 'completed', 'Placeholder report')
    expect(() => routePipelineVisit(db, run, taskId, { next: ['red'] })).toThrow(
      '--acceptance-file'
    )
    expect(visits()).toHaveLength(1)
    const acceptance = {
      criterion: 'Round 0.005 up',
      command: 'node round.test.cjs',
      inputs: ['round.test.cjs'],
      failure: 'rounded down',
      success: 'rounded up',
      verify: 'npm test'
    }
    expect(() =>
      routePipelineVisit(db, run, taskId, {
        next: ['red'],
        acceptance: { ...acceptance, verify: 'node --version' }
      })
    ).toThrow('configured project verification')
    expect(visits()).toHaveLength(1)
    routePipelineVisit(db, run, taskId, { next: ['red'], acceptance })
    routePipelineVisit(db, run, taskId, { next: ['red'], acceptance })
    expect(() =>
      routePipelineVisit(db, run, taskId, {
        next: ['red'],
        acceptance: { ...acceptance, criterion: 'Round down' }
      })
    ).toThrow('different route')
    expect(visits()).toHaveLength(2)
    expect(visits()[0]?.acceptance?.criterion).toBe('Round 0.005 up')
  } finally {
    db.close()
  }
})
