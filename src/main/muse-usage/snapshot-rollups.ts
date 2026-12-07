import type {
  MuseUsageBreakdownKind,
  MuseUsageBreakdownRow,
  MuseUsageDailyPoint,
  MuseUsageRange,
  MuseUsageScope,
  MuseUsageSessionRow,
  MuseUsageSummary
} from '../../shared/agent-usage/analytics/muse-usage-types'
import type { MuseUsageDailyAggregate, MuseUsageSession } from './types'
import {
  addUsageTotals,
  buildUsageDailyPoints,
  buildUsageRecentSessions,
  buildUsageTopKeys,
  countUsageBreakdownSessions,
  emptyUsageTotals
} from '../usage/rollups/usage-token-rollups'

export function buildMuseUsageSummary(
  scope: MuseUsageScope,
  range: MuseUsageRange,
  filteredDaily: MuseUsageDailyAggregate[],
  filteredSessions: MuseUsageSession[]
): MuseUsageSummary {
  const totals = emptyUsageTotals()
  let events = 0
  for (const row of filteredDaily) {
    addUsageTotals(totals, row)
    events += row.eventCount
  }
  const { topModel, topProject } = buildUsageTopKeys(filteredDaily, (row) => row.totalTokens)
  return {
    scope,
    range,
    sessions: filteredSessions.length,
    events,
    ...totals,
    topModel,
    topProject,
    hasAnyMuseData: filteredSessions.length > 0 || filteredDaily.length > 0
  }
}

export function buildMuseUsageDailyPoints(
  filteredDaily: MuseUsageDailyAggregate[]
): MuseUsageDailyPoint[] {
  return buildUsageDailyPoints(filteredDaily)
}

export function buildMuseUsageBreakdownRows(
  kind: MuseUsageBreakdownKind,
  scope: MuseUsageScope,
  filteredDaily: MuseUsageDailyAggregate[],
  filteredSessions: MuseUsageSession[]
): MuseUsageBreakdownRow[] {
  const rows = new Map<string, MuseUsageBreakdownRow>()
  for (const daily of filteredDaily) {
    const key = kind === 'model' ? (daily.model ?? 'unknown') : daily.projectKey
    const label = kind === 'model' ? (daily.model ?? 'Unknown model') : daily.projectLabel
    const existing = rows.get(key) ?? { key, label, sessions: 0, events: 0, ...emptyUsageTotals() }
    existing.events += daily.eventCount
    addUsageTotals(existing, daily)
    rows.set(key, existing)
  }

  countUsageBreakdownSessions(
    rows,
    filteredSessions,
    (session) =>
      kind === 'model'
        ? session.locationModelBreakdown
            .filter((entry) => scope === 'all' || entry.worktreeId !== null)
            .map((entry) => entry.modelKey)
        : session.locationBreakdown
            .filter((entry) => scope === 'all' || entry.worktreeId !== null)
            .map((entry) => entry.locationKey),
    true
  )

  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}

export function buildMuseUsageRecentSessions(
  filteredSessions: MuseUsageSession[],
  limit = 10
): MuseUsageSessionRow[] {
  return buildUsageRecentSessions(filteredSessions, limit)
}
