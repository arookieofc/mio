import type { CodexUsageScope } from '../../shared/agent-usage/analytics/codex-usage-types'
import type { CodexUsagePersistedState } from './types'
import {
  addUsageTotals,
  emptyUsageTotals,
  type UsageTokenTotals
} from '../usage/rollups/usage-token-rollups'

export type ScopedCodexUsageModelRow = UsageTokenTotals & {
  modelKey: string
  modelLabel: string
  hasInferredPricing: boolean
  eventCount: number
}

export function getScopedSessionModels(
  session: CodexUsagePersistedState['sessions'][number],
  scope: CodexUsageScope
): ScopedCodexUsageModelRow[] {
  if (scope === 'all' || session.locationModelBreakdown.length === 0) {
    return session.modelBreakdown
  }

  const rows = new Map<string, ScopedCodexUsageModelRow>()
  for (const entry of session.locationModelBreakdown) {
    if (entry.worktreeId === null) {
      continue
    }
    const existing = rows.get(entry.modelKey) ?? {
      modelKey: entry.modelKey,
      modelLabel: entry.modelLabel,
      hasInferredPricing: false,
      eventCount: 0,
      ...emptyUsageTotals()
    }
    existing.hasInferredPricing ||= entry.hasInferredPricing
    existing.eventCount += entry.eventCount
    addUsageTotals(existing, entry)
    rows.set(entry.modelKey, existing)
  }
  return [...rows.values()].sort((left, right) => right.totalTokens - left.totalTokens)
}

export function getScopedSessionPrimaryModel(
  session: CodexUsagePersistedState['sessions'][number],
  scope: CodexUsageScope
): string | null {
  const scopedModels = getScopedSessionModels(session, scope)
  if (scopedModels.length === 0) {
    return session.primaryModel
  }
  if (scopedModels.length === 1) {
    return scopedModels[0]?.modelLabel ?? null
  }
  return 'Mixed models'
}
