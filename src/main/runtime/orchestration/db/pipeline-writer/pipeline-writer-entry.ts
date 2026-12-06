import { parentPort } from 'node:worker_threads'
import Database from '../../../../sqlite/sync-database'
import { installWorkerSendLedger } from '../../../../worker-threads/worker-send-ledger'
import { OrchestrationError } from '../../orchestration-error'
import { insertRunRow } from '../runs/run-create'
import { rememberRunCoordinatorHandle } from '../runs/run-coordinator-mail-routing'
import { getRunRaw, requireRun } from '../runs/run-lookup'
import { createTask, getTask, listTasks } from '../tasks/task-store'
import { createPipelineTasks, overridePipelineNode, routePipelineVisit } from './pipeline-mutations'
import type { PipelineWriteRequest, PipelineWriteResponse } from './pipeline-writer-protocol'

installWorkerSendLedger('mio-pipeline-writer')

function handlePipelineWrite({
  id,
  path,
  closed,
  write
}: PipelineWriteRequest): PipelineWriteResponse {
  const assertOpen = (): void => {
    if (Atomics.load(closed, 0)) {
      throw new Error('The workflow database is closed.')
    }
  }
  try {
    assertOpen()
    const db = new Database(path, { fileMustExist: true, timeout: 5000 })
    try {
      db.pragma('synchronous = NORMAL')
      db.pragma('temp_store = MEMORY')
      const store = {
        db,
        createTask,
        getTask,
        listTasks,
        getRunRaw,
        requireRun,
        insertRunRow,
        rememberRunCoordinatorHandle
      }
      if (write.kind === 'create') {
        const { runId, sessionId, objective, pipeline, context } = write
        createPipelineTasks(
          store,
          runId,
          sessionId,
          objective,
          pipeline,
          context,
          assertOpen,
          write.githubIssue,
          write.runtimeTarget,
          write.defaults,
          write.overrides
        )
        return { id, ok: true, result: null }
      }
      if (write.kind === 'override') {
        const result = overridePipelineNode(
          store,
          write.run,
          write.nodeId,
          write.override,
          assertOpen
        )
        return { id, ok: true, result }
      }
      const result = routePipelineVisit(
        store,
        write.run,
        write.taskId,
        write.decision,
        assertOpen,
        write.github,
        write.automatic
      )
      return { id, ok: true, result }
    } finally {
      db.close()
    }
  } catch (error) {
    return {
      id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      ...(error instanceof OrchestrationError ? { code: error.code } : {})
    }
  }
}

const port = parentPort
port?.on('message', (request: PipelineWriteRequest) => {
  port.postMessage(handlePipelineWrite(request))
})
