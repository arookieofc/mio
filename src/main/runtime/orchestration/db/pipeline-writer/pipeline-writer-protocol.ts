import type { MioSessionId } from '../../../../../shared/agent-session/identity/mio-session-address'
import type { AutomationPipeline } from '../../../../../shared/automations/automation-pipeline'
import type { RunRow, TaskRow } from '../orchestration-records'

export type PipelineCoordinator = Pick<
  RunRow,
  | 'id'
  | 'consumer_generation'
  | 'coordinator_mio_session_id'
  | 'coordinator_mio_session_id_generation'
  | 'coordinator_handle'
  | 'coordinator_pane_key'
>

export type PipelineRoute = { next: string[] } | { hold: string }

export type PipelineRouteResult = { task: TaskRow; stopped: string | undefined }

export type PipelineWrite =
  | {
      kind: 'create'
      runId: string
      sessionId: MioSessionId
      objective: string
      pipeline: AutomationPipeline
      context: string
    }
  | { kind: 'route'; run: PipelineCoordinator; taskId: string; decision: PipelineRoute }

export type PipelineWriteRequest = {
  id: number
  path: string
  closed: Int32Array<SharedArrayBuffer>
  write: PipelineWrite
}

export type PipelineWriteResponse =
  | { id: number; ok: true; result: PipelineRouteResult | null }
  | { id: number; ok: false; error: string; code?: string }
