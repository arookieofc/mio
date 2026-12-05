import { highestUsageKey } from '../usage/rollups/highest-usage-key'
import type {
  OpenCodeUsageBreakdownKind,
  OpenCodeUsageBreakdownRow,
  OpenCodeUsageDailyPoint,
  OpenCodeUsageRange,
  OpenCodeUsageScope,
  OpenCodeUsageSessionRow,
  OpenCodeUsageSummary
} from '../../shared/agent-usage/analytics/opencode-usage-types'
import type { OpenCodeUsageDailyAggregate, OpenCodeUsageSession } from './types'
import {
  addUsageTotals,
  buildUsageDailyPoints,
  buildUsageRecentSessions,
  emptyUsageTotals
} from '../usage/rollups/usage-token-rollups'

function addCost(left: number | null, right: number | null): number | null {
  if (left === null && right === null) {
    return null
  }
  return (left ?? 0) + (right ?? 0)
}

export function buildOpenCodeUsageSummary(
  scope: OpenCodeUsageScope,
  range: OpenCodeUsageRange,
  filteredDaily: OpenCodeUsageDailyAggregate[],
  filteredSessions: OpenCodeUsageSession[]
): OpenCodeUsageSummary {
  const totals = emptyUsageTotals()
  let events = 0
  let estimatedCostUsd: number | null = null
  const byModel = new Map<string, number>()
  const byProject = new Map<string, number>()

  for (const row of filteredDaily) {
    addUsageTotals(totals, row)
    events += row.eventCount
    estimatedCostUsd = addCost(estimatedCostUsd, row.estimatedCostUsd)
    byModel.set(
      row.model ?? 'Unknown model',
      (byModel.get(row.model ?? 'Unknown model') ?? 0) + row.totalTokens
    )
    byProject.set(row.projectLabel, (byProject.get(row.projectLabel) ?? 0) + row.totalTokens)
  }

  const topModel = highestUsageKey(byModel)
  const topProject = highestUsageKey(byProject)

  return {
    scope,
    range,
    sessions: filteredSessions.length,
    events,
    ...totals,
    estimatedCostUsd,
    topModel,
    topProject,
    hasAnyOpenCodeData: filteredSessions.length > 0 || filteredDaily.length > 0
  }
}

export function buildOpenCodeUsageDailyPoints(
  filteredDaily: OpenCodeUsageDailyAggregate[]
): OpenCodeUsageDailyPoint[] {
  return buildUsageDailyPoints(filteredDaily)
}

export function buildOpenCodeUsageBreakdownRows(
  kind: OpenCodeUsageBreakdownKind,
  filteredDaily: OpenCodeUsageDailyAggregate[],
  filteredSessions: OpenCodeUsageSession[]
): OpenCodeUsageBreakdownRow[] {
  const rows = new Map<string, OpenCodeUsageBreakdownRow>()

  for (const daily of filteredDaily) {
    const key = kind === 'model' ? (daily.model ?? 'unknown') : daily.projectKey
    const label = kind === 'model' ? (daily.model ?? 'Unknown model') : daily.projectLabel
    const existing = rows.get(key) ?? {
      key,
      label,
      sessions: 0,
      events: 0,
      ...emptyUsageTotals(),
      estimatedCostUsd: null
    }
    existing.events += daily.eventCount
    addUsageTotals(existing, daily)
    existing.estimatedCostUsd = addCost(existing.estimatedCostUsd, daily.estimatedCostUsd)
    rows.set(key, existing)
  }

  if (kind === 'model') {
    for (const session of filteredSessions) {
      for (const entry of session.modelBreakdown) {
        const row = rows.get(entry.modelKey)
        if (row) {
          row.sessions++
        }
      }
    }
  } else {
    for (const session of filteredSessions) {
      for (const entry of session.locationBreakdown) {
        const row = rows.get(entry.locationKey)
        if (row) {
          row.sessions++
        }
      }
    }
  }

  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}

export function buildOpenCodeUsageRecentSessions(
  filteredSessions: OpenCodeUsageSession[],
  limit = 10
): OpenCodeUsageSessionRow[] {
  return buildUsageRecentSessions(filteredSessions, limit)
}
