import type { GitHubWorkflowEvidence } from './github-workflow-gate'
import type { PipelineTestEvidence } from './pipeline-runtime'

export type PipelineActivityFact =
  | {
      kind: 'task'
      status: 'dispatched' | 'blocked' | 'failed' | 'completed'
      detail?: string | null
      dispatchId?: string | null
    }
  | { kind: 'test-started' }
  | {
      kind: 'route'
      action: 'wait' | 'advance' | 'retry' | 'stop'
      by: 'coordinator' | 'mio'
      reason?: string
      next?: string[]
      test?: Pick<PipelineTestEvidence, 'exitCode' | 'headSha' | 'timedOut' | 'error'>
      github?: GitHubWorkflowEvidence
    }

export type PipelineActivity = PipelineActivityFact & {
  sequence: number
  at: number
  taskId: string
}

export type PipelineActivityPage = { events: PipelineActivity[]; before: number | null }
