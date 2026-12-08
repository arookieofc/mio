import {
  decideWorkerTerminalRelease,
  WORKER_SETTLED_STATES,
  WORKER_TERMINAL_RELEASABLE_ROW_SQL,
  type WorkerTerminalResourceRow,
  type WorkerTerminalRetainedReason
} from '../../terminal-authority/release/worker-terminal-ownership'
import { OrchestrationError } from '../../orchestration-error'
import type { OrchestrationDb } from '../orchestration-db'
import type { WorkerDispatchState } from '../orchestration-records'

type WorkerTerminalReleaseRequestResult =
  | { disposition: 'requested'; resource: WorkerTerminalResourceRow }
  | { disposition: 'already_released'; resource: WorkerTerminalResourceRow }
  | {
      disposition: 'retained'
      resource: WorkerTerminalResourceRow | null
      reason: WorkerTerminalRetainedReason
    }

export function requestSettledWorkerTerminalRelease(
  database: OrchestrationDb,
  dispatchId: string,
  mode: 'local' | 'remote' | 'recovery',
  readWorker: () => { state: WorkerDispatchState } | null
): WorkerTerminalReleaseRequestResult {
  database.db.exec('BEGIN IMMEDIATE')
  try {
    const worker = readWorker()
    if (!worker) {
      database.db.exec('COMMIT')
      return { disposition: 'retained', resource: null, reason: 'no_owned_resource' }
    }
    const { state } = worker
    if (!WORKER_SETTLED_STATES.includes(state)) {
      // Uncertain workers stay open until the coordinator reviews them.
      const label = mode === 'local' ? 'Dispatch' : 'Remote Dispatch'
      throw new OrchestrationError(
        'dispatch_inactive',
        `${label} ${dispatchId} is ${state}; only a settled worker can release. Use worker-stop to cancel an active worker.`
      )
    }
    const resource = database.getWorkerTerminalResourceByOwner(dispatchId)
    if (!resource) {
      const transferred = database.getWorkerTerminalResourceFormerlyOwnedBy(dispatchId)
      database.db.exec('COMMIT')
      return transferred
        ? { disposition: 'retained', resource: transferred, reason: 'ownership_transferred' }
        : { disposition: 'retained', resource: null, reason: 'no_owned_resource' }
    }
    const decision = decideWorkerTerminalRelease(resource)
    if (decision.action === 'already_released') {
      database.db.exec('COMMIT')
      return { disposition: 'already_released', resource }
    }
    if (state === 'stopped' || state === 'abandoned') {
      database.db.exec('COMMIT')
      return { disposition: 'retained', resource, reason: 'identity_unproven' }
    }
    if (decision.action === 'retained') {
      database.db.exec('COMMIT')
      return { disposition: 'retained', resource, reason: decision.reason }
    }
    if (
      mode === 'recovery' &&
      resource.release_state !== 'requested' &&
      resource.release_state !== 'releasing'
    ) {
      database.db.exec('COMMIT')
      return {
        disposition: 'retained',
        resource,
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: retained_reason is only ever written from WorkerTerminalRetainedReason values.
        reason: (resource.retained_reason as WorkerTerminalRetainedReason) ?? 'identity_unproven'
      }
    }
    if (
      mode === 'local' &&
      resource.release_state === 'retained' &&
      resource.retained_reason === 'user_requested'
    ) {
      database.db
        .prepare('DELETE FROM worker_terminal_archives WHERE dispatch_id = ?')
        .run(dispatchId)
    }
    database.db
      .prepare(
        `UPDATE worker_terminal_resources
         SET release_state = CASE
               WHEN release_state = 'releasing' THEN 'releasing'
               ELSE 'requested'
             END,
             retained_reason = NULL,
             auto_release_at = CASE WHEN ? THEN auto_release_at ELSE NULL END,
             release_requested_at = COALESCE(release_requested_at, datetime('now')),
             release_error = NULL, updated_at = datetime('now')
         WHERE id = ? AND ${WORKER_TERMINAL_RELEASABLE_ROW_SQL}`
      )
      .run(mode === 'recovery' ? 1 : 0, resource.id)
    database.db.exec('COMMIT')
    return { disposition: 'requested', resource: database.getWorkerTerminalResource(resource.id)! }
  } catch (error) {
    database.db.exec('ROLLBACK')
    throw error
  }
}
