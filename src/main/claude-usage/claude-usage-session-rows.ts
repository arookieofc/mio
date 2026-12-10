import type {
  ClaudeUsageRange,
  ClaudeUsageScope,
  ClaudeUsageSessionRow
} from '../../shared/agent-usage/analytics/claude-usage-types'
import type { ClaudeUsagePersistedState } from './types'
import { getSessionProjectLabel } from './usage-aggregation'
import { filterUsageSessions } from '../usage/reporting/range-query/usage-scope-filters'
import {
  usageSessionDurationMinutes,
  usageSessionRowLocations
} from '../usage/rollups/usage-token-rollups'

export function buildRecentSessions(
  state: ClaudeUsagePersistedState,
  scope: ClaudeUsageScope,
  range: ClaudeUsageRange,
  limit = 12
): ClaudeUsageSessionRow[] {
  return filterUsageSessions(state.sessions, scope, range)
    .slice(0, limit)
    .map((session) => {
      const scopedLocations = usageSessionRowLocations(session.locationBreakdown, scope)
      const totals = scopedLocations.reduce(
        (acc, entry) => {
          acc.turns += entry.turnCount
          acc.inputTokens += entry.inputTokens
          acc.outputTokens += entry.outputTokens
          acc.cacheReadTokens += entry.cacheReadTokens
          acc.cacheWriteTokens += entry.cacheWriteTokens
          return acc
        },
        {
          turns: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0,
          cacheWriteTokens: 0
        }
      )
      return {
        sessionId: session.sessionId,
        lastActiveAt: session.lastTimestamp,
        durationMinutes: usageSessionDurationMinutes(session),
        projectLabel: getSessionProjectLabel(scopedLocations),
        branch: session.lastGitBranch,
        model: session.model,
        turns: totals.turns,
        inputTokens: totals.inputTokens,
        outputTokens: totals.outputTokens,
        cacheReadTokens: totals.cacheReadTokens,
        cacheWriteTokens: totals.cacheWriteTokens
      }
    })
}
