import { highestUsageKey } from '../usage/rollups/highest-usage-key'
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
  const byModel = new Map<string, number>()
  const byProject = new Map<string, number>()
  for (const row of filteredDaily) {
    addUsageTotals(totals, row)
    events += row.eventCount
    const model = row.model ?? 'Unknown model'
    byModel.set(model, (byModel.get(model) ?? 0) + row.totalTokens)
    byProject.set(row.projectLabel, (byProject.get(row.projectLabel) ?? 0) + row.totalTokens)
  }
  return {
    scope,
    range,
    sessions: filteredSessions.length,
    events,
    ...totals,
    topModel: highestUsageKey(byModel),
    topProject: highestUsageKey(byProject),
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

  for (const session of filteredSessions) {
    const keys =
      kind === 'model'
        ? session.locationModelBreakdown
            .filter((entry) => scope === 'all' || entry.worktreeId !== null)
            .map((entry) => entry.modelKey)
        : session.locationBreakdown
            .filter((entry) => scope === 'all' || entry.worktreeId !== null)
            .map((entry) => entry.locationKey)
    for (const key of new Set(keys)) {
      const row = rows.get(key)
      if (row) {
        row.sessions++
      }
    }
  }

  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}

export function buildMuseUsageRecentSessions(
  filteredSessions: MuseUsageSession[],
  limit = 10
): MuseUsageSessionRow[] {
  return buildUsageRecentSessions(filteredSessions, limit)
}
