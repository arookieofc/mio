import type { AgentUsageTokenTotals } from '../../shared/agent-usage/analytics/usage-analytics-types'
import type {
  UsageDailyAggregate,
  UsageLocationBreakdown,
  UsageLocationModelBreakdown,
  UsageModelBreakdown,
  UsageSession
} from '../usage/rollups/usage-rollup-records'

export type OpenCodeUsageProcessedDatabase = {
  path: string
  mtimeMs: number
  size: number
}

export type OpenCodeUsageMetric = {
  estimatedCostUsd: number | null
  cacheWriteInputTokens?: number
}

export type OpenCodeUsageLocationBreakdown = UsageLocationBreakdown<OpenCodeUsageMetric>

export type OpenCodeUsageModelBreakdown = UsageModelBreakdown<OpenCodeUsageMetric>

export type OpenCodeUsageLocationModelBreakdown = UsageLocationModelBreakdown<OpenCodeUsageMetric>

export type OpenCodeUsageSession = UsageSession<OpenCodeUsageMetric>

export type OpenCodeUsageDailyAggregate = UsageDailyAggregate<OpenCodeUsageMetric>

export type OpenCodeUsagePersistedDatabase = OpenCodeUsageProcessedDatabase & {
  sessions: OpenCodeUsageSession[]
  dailyAggregates: OpenCodeUsageDailyAggregate[]
  /** Persist ownership so sibling backups cannot double-count sessions across scans. */
  ownedSessionIds: string[]
  /** Only databases with deferred claims need reparse when an owner disappears. */
  hasDeferredClaims: boolean
}

export type OpenCodeUsagePersistedState = {
  schemaVersion: number
  worktreeFingerprint: string | null
  processedDatabases: OpenCodeUsagePersistedDatabase[]
  sessions: OpenCodeUsageSession[]
  dailyAggregates: OpenCodeUsageDailyAggregate[]
  scanState: {
    enabled: boolean
    lastScanStartedAt: number | null
    lastScanCompletedAt: number | null
    lastScanError: string | null
  }
}

export type OpenCodeUsageParsedEvent = AgentUsageTokenTotals &
  OpenCodeUsageMetric & {
    sessionId: string
    timestamp: string
    model: string | null
    cwd: string | null
  }

export type OpenCodeUsageAttributedEvent = OpenCodeUsageParsedEvent & {
  day: string
  projectKey: string
  projectLabel: string
  repoId: string | null
  worktreeId: string | null
}
