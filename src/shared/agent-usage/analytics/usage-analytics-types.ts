export type AgentUsageTokenTotals = {
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
  reasoningOutputTokens: number
  totalTokens: number
}

export type AgentUsageScanState<DataPresenceKey extends string> = {
  enabled: boolean
  isScanning: boolean
  lastScanStartedAt: number | null
  lastScanCompletedAt: number | null
  lastScanError: string | null
} & Record<DataPresenceKey, boolean>

export type AgentUsageSnapshot<ScanState, Summary, DailyPoint, BreakdownRow, SessionRow> = {
  scanState: ScanState
  summary: Summary
  daily: DailyPoint[]
  modelBreakdown: BreakdownRow[]
  projectBreakdown: BreakdownRow[]
  recentSessions: SessionRow[]
}
