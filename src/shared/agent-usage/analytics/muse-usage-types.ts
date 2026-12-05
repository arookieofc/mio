import type {
  AgentUsageScanState,
  AgentUsageSnapshot,
  AgentUsageTokenTotals
} from './usage-analytics-types'

export type MuseUsageScope = 'mio' | 'all'
export type MuseUsageRange = '7d' | '30d' | '90d' | 'all'
export type MuseUsageBreakdownKind = 'model' | 'project'

export type MuseUsageScanState = AgentUsageScanState<'hasAnyMuseData'>

export type MuseUsageSummary = AgentUsageTokenTotals & {
  scope: MuseUsageScope
  range: MuseUsageRange
  sessions: number
  events: number
  topModel: string | null
  topProject: string | null
  hasAnyMuseData: boolean
}

export type MuseUsageDailyPoint = AgentUsageTokenTotals & { day: string }

export type MuseUsageBreakdownRow = AgentUsageTokenTotals & {
  key: string
  label: string
  sessions: number
  events: number
}

export type MuseUsageSessionRow = AgentUsageTokenTotals & {
  sessionId: string
  lastActiveAt: string
  durationMinutes: number
  projectLabel: string
  model: string | null
  events: number
}

export type MuseUsageSnapshot = AgentUsageSnapshot<
  MuseUsageScanState,
  MuseUsageSummary,
  MuseUsageDailyPoint,
  MuseUsageBreakdownRow,
  MuseUsageSessionRow
>
