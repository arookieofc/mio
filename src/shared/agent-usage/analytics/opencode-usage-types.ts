import type {
  AgentUsageBreakdownRow,
  AgentUsageScanState,
  AgentUsageSessionRow,
  AgentUsageSnapshot,
  AgentUsageSummary,
  AgentUsageTokenTotals
} from './usage-analytics-types'

export type OpenCodeUsageScope = 'mio' | 'all'
export type OpenCodeUsageRange = '7d' | '30d' | '90d' | 'all'
export type OpenCodeUsageBreakdownKind = 'model' | 'project'

export type OpenCodeUsageScanState = AgentUsageScanState<'hasAnyOpenCodeData'>

export type OpenCodeUsageSummary = AgentUsageSummary<'hasAnyOpenCodeData'> & {
  estimatedCostUsd: number | null
}

export type OpenCodeUsageDailyPoint = AgentUsageTokenTotals & { day: string }

export type OpenCodeUsageBreakdownRow = AgentUsageBreakdownRow & {
  estimatedCostUsd: number | null
}

export type OpenCodeUsageSessionRow = AgentUsageSessionRow

export type OpenCodeUsageSnapshot = AgentUsageSnapshot<
  OpenCodeUsageScanState,
  OpenCodeUsageSummary,
  OpenCodeUsageDailyPoint,
  OpenCodeUsageBreakdownRow,
  OpenCodeUsageSessionRow
>
