import {
  addUsagePriceEstimate,
  buildUsageTopKeys,
  countUsageBreakdownSessions,
  emptyUsagePriceEstimate,
  usageLocationsInScope
} from '../usage/rollups/usage-token-rollups'
import type {
  ClaudeUsageBreakdownKind,
  ClaudeUsageBreakdownRow,
  ClaudeUsageDailyPoint,
  ClaudeUsageRange,
  ClaudeUsageScope,
  ClaudeUsageSummary
} from '../../shared/agent-usage/analytics/claude-usage-types'
import type { ClaudeUsagePersistedState } from './types'
import { estimateCostUsd } from './claude-model-pricing'
import { addBillableTokens, NO_TOKENS, type ClaudeBillableTokens } from './claude-billable-tokens'
import {
  filterUsageDaily,
  filterUsageSessions
} from '../usage/reporting/range-query/usage-scope-filters'

export function buildSummary(
  state: ClaudeUsagePersistedState,
  scope: ClaudeUsageScope,
  range: ClaudeUsageRange
): ClaudeUsageSummary {
  const filteredDaily = filterUsageDaily(state.dailyAggregates, scope, range)
  const filteredSessions = filterUsageSessions(state.sessions, scope, range)

  let inputTokens = 0
  let outputTokens = 0
  let cacheReadTokens = 0
  let cacheWriteTokens = 0
  let turns = 0
  let zeroCacheReadTurns = 0
  const pricing = emptyUsagePriceEstimate()

  for (const row of filteredDaily) {
    inputTokens += row.inputTokens
    outputTokens += row.outputTokens
    cacheReadTokens += row.cacheReadTokens
    cacheWriteTokens += row.cacheWriteTokens
    turns += row.turnCount
    zeroCacheReadTurns += row.zeroCacheReadTurnCount
    addUsagePriceEstimate(pricing, row.model, estimateCostUsd(row.model, row))
  }

  const { topModel, topProject } = buildUsageTopKeys(
    filteredDaily,
    (row) => row.inputTokens + row.outputTokens
  )

  return {
    scope,
    range,
    sessions: filteredSessions.length,
    turns,
    zeroCacheReadTurns,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    cacheReuseRate:
      inputTokens + cacheReadTokens > 0 ? cacheReadTokens / (inputTokens + cacheReadTokens) : null,
    ...pricing,
    topModel,
    topProject,
    // Scope the empty state to the selected filters, not all persisted usage.
    hasAnyClaudeData: filteredSessions.length > 0 || filteredDaily.length > 0
  }
}

export function buildDaily(
  state: ClaudeUsagePersistedState,
  scope: ClaudeUsageScope,
  range: ClaudeUsageRange
): ClaudeUsageDailyPoint[] {
  const byDay = new Map<string, ClaudeUsageDailyPoint>()
  for (const row of filterUsageDaily(state.dailyAggregates, scope, range)) {
    const existing = byDay.get(row.day) ?? {
      day: row.day,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0
    }
    existing.inputTokens += row.inputTokens
    existing.outputTokens += row.outputTokens
    existing.cacheReadTokens += row.cacheReadTokens
    existing.cacheWriteTokens += row.cacheWriteTokens
    byDay.set(row.day, existing)
  }
  return [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day))
}

export function buildBreakdown(
  state: ClaudeUsagePersistedState,
  scope: ClaudeUsageScope,
  range: ClaudeUsageRange,
  kind: ClaudeUsageBreakdownKind
): ClaudeUsageBreakdownRow[] {
  const rows = new Map<string, ClaudeUsageBreakdownRow>()
  // Keep pricing-only token splits separate from renderer rows.
  const billableByKey = new Map<string, ClaudeBillableTokens>()
  const filteredDaily = filterUsageDaily(state.dailyAggregates, scope, range)
  const filteredSessions = filterUsageSessions(state.sessions, scope, range)

  for (const daily of filteredDaily) {
    const key = kind === 'model' ? (daily.model ?? 'unknown') : daily.projectKey
    const label = kind === 'model' ? (daily.model ?? 'Unknown model') : daily.projectLabel
    const existing = rows.get(key) ?? {
      key,
      label,
      sessions: 0,
      turns: 0,
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      estimatedCostUsd: null
    }
    existing.turns += daily.turnCount
    existing.inputTokens += daily.inputTokens
    existing.outputTokens += daily.outputTokens
    existing.cacheReadTokens += daily.cacheReadTokens
    existing.cacheWriteTokens += daily.cacheWriteTokens
    billableByKey.set(key, addBillableTokens(billableByKey.get(key) ?? NO_TOKENS, daily))
    rows.set(key, existing)
  }

  countUsageBreakdownSessions(
    rows,
    filteredSessions,
    (session) =>
      kind === 'model'
        ? [session.model ?? 'unknown']
        : usageLocationsInScope(session.locationBreakdown, scope).map((entry) => entry.locationKey),
    true
  )

  for (const row of rows.values()) {
    if (kind === 'model') {
      row.estimatedCostUsd = estimateCostUsd(row.key, billableByKey.get(row.key) ?? NO_TOKENS)
    }
  }

  return [...rows.values()].sort((left, right) => {
    const leftTotal = left.inputTokens + left.outputTokens
    const rightTotal = right.inputTokens + right.outputTokens
    return rightTotal - leftTotal
  })
}
