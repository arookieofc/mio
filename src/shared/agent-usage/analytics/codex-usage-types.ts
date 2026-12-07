import type {
  AgentUsageScanState,
  AgentUsageSnapshot,
  AgentUsageTokenTotals
} from './usage-analytics-types'

export type CodexUsageScope = 'mio' | 'all'
export type CodexUsageRange = '7d' | '30d' | '90d' | 'all'
export type CodexUsageBreakdownKind = 'model' | 'project'

export type CodexUsageScanState = AgentUsageScanState<'hasAnyCodexData'>

export type CodexUsageSummary = AgentUsageTokenTotals & {
  scope: CodexUsageScope
  range: CodexUsageRange
  sessions: number
  events: number
  estimatedCostUsd: number | null
  /** A row carried a model name that `MODEL_PRICING` has no entry for, so its tokens are missing from `estimatedCostUsd`. */
  hasUnpricedModels: boolean
  topModel: string | null
  topProject: string | null
  hasAnyCodexData: boolean
}

export type CodexUsageDailyPoint = AgentUsageTokenTotals & { day: string }

export type CodexUsageBreakdownRow = AgentUsageTokenTotals & {
  key: string
  label: string
  sessions: number
  events: number
  estimatedCostUsd: number | null
  hasInferredPricing: boolean
}

export type CodexUsageSessionRow = AgentUsageTokenTotals & {
  sessionId: string
  lastActiveAt: string
  durationMinutes: number
  projectLabel: string
  model: string | null
  events: number
  hasInferredPricing: boolean
}

export type CodexUsageSnapshot = AgentUsageSnapshot<
  CodexUsageScanState,
  CodexUsageSummary,
  CodexUsageDailyPoint,
  CodexUsageBreakdownRow,
  CodexUsageSessionRow
>
