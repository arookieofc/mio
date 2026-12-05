import {
  buildUsageDailyPoints,
  buildUsageTopKeys,
  countUsageBreakdownSessions
} from '../usage/rollups/usage-token-rollups'
import type {
  CodexUsageBreakdownKind,
  CodexUsageBreakdownRow,
  CodexUsageDailyPoint,
  CodexUsageRange,
  CodexUsageScope,
  CodexUsageSummary
} from '../../shared/agent-usage/analytics/codex-usage-types'
import type { CodexLongContextTokens, CodexUsagePersistedState } from './types'
import { estimateCostUsd } from './codex-usage-cost-estimate'
import {
  getFilteredDaily,
  getFilteredSessions,
  getScopedSessionModels
} from './codex-usage-scope-filters'

export function buildSummary(
  state: CodexUsagePersistedState,
  scope: CodexUsageScope,
  range: CodexUsageRange
): CodexUsageSummary {
  const filteredDaily = getFilteredDaily(state, scope, range)
  const filteredSessions = getFilteredSessions(state, scope, range)

  let inputTokens = 0
  let cachedInputTokens = 0
  let outputTokens = 0
  let reasoningOutputTokens = 0
  let totalTokens = 0
  let events = 0
  let estimatedCostUsd = 0
  let hasAnyBillableCost = false
  let hasUnpricedModels = false
  for (const row of filteredDaily) {
    inputTokens += row.inputTokens
    cachedInputTokens += row.cachedInputTokens
    outputTokens += row.outputTokens
    reasoningOutputTokens += row.reasoningOutputTokens
    totalTokens += row.totalTokens
    events += row.eventCount
    const cost = estimateCostUsd(row.model, row)
    if (cost !== null) {
      hasAnyBillableCost = true
      estimatedCostUsd += cost
    } else if (row.model !== null) {
      hasUnpricedModels = true
    }
  }

  const { topModel, topProject } = buildUsageTopKeys(filteredDaily, (row) => row.totalTokens)

  return {
    scope,
    range,
    sessions: filteredSessions.length,
    events,
    inputTokens,
    cachedInputTokens,
    outputTokens,
    reasoningOutputTokens,
    totalTokens,
    estimatedCostUsd: hasAnyBillableCost ? estimatedCostUsd : null,
    hasUnpricedModels,
    topModel,
    topProject,
    hasAnyCodexData: filteredSessions.length > 0 || filteredDaily.length > 0
  }
}

export function buildDaily(
  state: CodexUsagePersistedState,
  scope: CodexUsageScope,
  range: CodexUsageRange
): CodexUsageDailyPoint[] {
  return buildUsageDailyPoints(getFilteredDaily(state, scope, range))
}

export function buildBreakdown(
  state: CodexUsagePersistedState,
  scope: CodexUsageScope,
  range: CodexUsageRange,
  kind: CodexUsageBreakdownKind
): CodexUsageBreakdownRow[] {
  const rows = new Map<string, CodexUsageBreakdownRow>()
  // Keep billing-only long-context counts out of renderer-facing rows.
  const longContextByKey = new Map<string, CodexLongContextTokens>()
  const filteredDaily = getFilteredDaily(state, scope, range)
  if (filteredDaily.length === 0) {
    return []
  }
  const filteredSessions = getFilteredSessions(state, scope, range)

  for (const daily of filteredDaily) {
    const key = kind === 'model' ? (daily.model ?? 'unknown') : daily.projectKey
    const label = kind === 'model' ? (daily.model ?? 'Unknown model') : daily.projectLabel
    const existing = rows.get(key) ?? {
      key,
      label,
      sessions: 0,
      events: 0,
      inputTokens: 0,
      cachedInputTokens: 0,
      outputTokens: 0,
      reasoningOutputTokens: 0,
      totalTokens: 0,
      estimatedCostUsd: null,
      hasInferredPricing: false
    }
    existing.events += daily.eventCount
    existing.inputTokens += daily.inputTokens
    existing.cachedInputTokens += daily.cachedInputTokens
    existing.outputTokens += daily.outputTokens
    existing.reasoningOutputTokens += daily.reasoningOutputTokens
    existing.totalTokens += daily.totalTokens
    existing.hasInferredPricing ||= daily.hasInferredPricing
    rows.set(key, existing)
    const longContext = longContextByKey.get(key) ?? {
      longContextInputTokens: 0,
      longContextCachedInputTokens: 0,
      longContextOutputTokens: 0
    }
    longContext.longContextInputTokens += daily.longContextInputTokens
    longContext.longContextCachedInputTokens += daily.longContextCachedInputTokens
    longContext.longContextOutputTokens += daily.longContextOutputTokens
    longContextByKey.set(key, longContext)
  }

  countUsageBreakdownSessions(
    rows,
    filteredSessions,
    (session) =>
      kind === 'model'
        ? getScopedSessionModels(session, scope).map((entry) => entry.modelKey)
        : session.locationBreakdown
            .filter((entry) => scope === 'all' || entry.worktreeId !== null)
            .map((entry) => entry.locationKey),
    true
  )

  for (const row of rows.values()) {
    const longContext = longContextByKey.get(row.key)
    row.estimatedCostUsd =
      kind === 'model' && longContext ? estimateCostUsd(row.key, { ...row, ...longContext }) : null
  }

  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}
