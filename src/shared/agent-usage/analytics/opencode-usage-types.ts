import type {
  AgentUsageScanState,
  AgentUsageSnapshot,
  AgentUsageTokenTotals
} from './usage-analytics-types'

export type OpenCodeUsageScope = 'mio' | 'all'
export type OpenCodeUsageRange = '7d' | '30d' | '90d' | 'all'
export type OpenCodeUsageBreakdownKind = 'model' | 'project'

export type OpenCodeUsageScanState = AgentUsageScanState<'hasAnyOpenCodeData'>

export type OpenCodeUsageSummary = AgentUsageTokenTotals & {
  scope: OpenCodeUsageScope
  range: OpenCodeUsageRange
  sessions: number
  events: number
  estimatedCostUsd: number | null
  topModel: string | null
  topProject: string | null
  hasAnyOpenCodeData: boolean
}

export type OpenCodeUsageDailyPoint = AgentUsageTokenTotals & { day: string }

export type OpenCodeUsageBreakdownRow = AgentUsageTokenTotals & {
  key: string
  label: string
  sessions: number
  events: number
  estimatedCostUsd: number | null
}

export type OpenCodeUsageSessionRow = AgentUsageTokenTotals & {
  sessionId: string
  lastActiveAt: string
  durationMinutes: number
  projectLabel: string
  model: string | null
  events: number
}

export type OpenCodeUsageSnapshot = AgentUsageSnapshot<
  OpenCodeUsageScanState,
  OpenCodeUsageSummary,
  OpenCodeUsageDailyPoint,
  OpenCodeUsageBreakdownRow,
  OpenCodeUsageSessionRow
>
