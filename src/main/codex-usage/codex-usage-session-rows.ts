import type {
  CodexUsageRange,
  CodexUsageScope,
  CodexUsageSessionRow
} from '../../shared/agent-usage/analytics/codex-usage-types'
import type { CodexUsagePersistedState } from './types'
import { getScopedSessionPrimaryModel } from './codex-usage-scope-filters'
import { filterUsageSessions } from '../usage/reporting/range-query/usage-scope-filters'
import {
  addUsageTotals,
  emptyUsageTotals,
  usageSessionDurationMinutes,
  usageSessionRowLocations
} from '../usage/rollups/usage-token-rollups'

export function buildRecentSessions(
  state: CodexUsagePersistedState,
  scope: CodexUsageScope,
  range: CodexUsageRange,
  limit = 12
): CodexUsageSessionRow[] {
  return filterUsageSessions(state.sessions, scope, range)
    .slice(0, limit)
    .map((session) => {
      const scopedLocations = usageSessionRowLocations(session.locationBreakdown, scope)
      const totals = scopedLocations.reduce(
        (acc, entry) => {
          acc.events += entry.eventCount
          addUsageTotals(acc, entry)
          acc.hasInferredPricing ||= entry.hasInferredPricing
          return acc
        },
        {
          events: 0,
          ...emptyUsageTotals(),
          hasInferredPricing: false
        }
      )
      return {
        sessionId: session.sessionId,
        lastActiveAt: session.lastTimestamp,
        durationMinutes: usageSessionDurationMinutes(session),
        projectLabel:
          scopedLocations.length > 1
            ? 'Multiple locations'
            : (scopedLocations[0]?.projectLabel ?? session.primaryProjectLabel),
        model: getScopedSessionPrimaryModel(session, scope),
        events: totals.events,
        inputTokens: totals.inputTokens,
        cachedInputTokens: totals.cachedInputTokens,
        outputTokens: totals.outputTokens,
        reasoningOutputTokens: totals.reasoningOutputTokens,
        totalTokens: totals.totalTokens,
        hasInferredPricing: session.hasInferredPricing || totals.hasInferredPricing
      }
    })
}
