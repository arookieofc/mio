export type PipelineFindingSeverity = 'error' | 'warning' | 'info'

export type PipelineFindingKind =
  | 'test-failed'
  | 'github-check'
  | 'github-changed'
  | 'visit-limit'
  | 'hold'
  | 'worker-report'
  | 'risk'

export type PipelineFindingLocation = { path: string; line: number }

export type PipelineFindingSource = {
  taskId: string
  nodeId: string
  nodeName: string
  agent?: string | null
}

export type PipelineFindingRisk =
  | { level: 'unclassified'; cause?: 'policy' | 'diff' }
  | {
      level: 'L2'
      fileCount: number
      reviewCount: number
      paths: { path: string; reason: string }[]
    }

export type PipelineFinding = {
  id: string
  kind: PipelineFindingKind
  severity: PipelineFindingSeverity
  detail: string
  truncated: boolean
  at?: number
  url?: string
  checkName?: string
  exitCode?: number | null
  timedOut?: boolean
  risk?: PipelineFindingRisk
  location?: PipelineFindingLocation
  source: PipelineFindingSource
}
