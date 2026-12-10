import type {
  MuseUsageBreakdownKind,
  MuseUsageBreakdownRow,
  MuseUsageRange,
  MuseUsageScope,
  MuseUsageSummary
} from '../../shared/agent-usage/analytics/muse-usage-types'
import type { MuseUsageDailyAggregate, MuseUsageSession } from './types'
import {
  addUsageTotals,
  buildUsageTopKeys,
  countUsageBreakdownSessions,
  emptyUsageTotals,
  usageLocationsInScope
} from '../usage/rollups/usage-token-rollups'

export {
  buildUsageDailyPoints as buildMuseUsageDailyPoints,
  buildUsageRecentSessions as buildMuseUsageRecentSessions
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
        ? usageLocationsInScope(session.locationModelBreakdown, scope).map(
            (entry) => entry.modelKey
          )
        : usageLocationsInScope(session.locationBreakdown, scope).map((entry) => entry.locationKey),
    true
  )

  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}
