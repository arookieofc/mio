import { highestUsageKey } from './highest-usage-key'
import type {
  AgentUsageSessionRow,
  AgentUsageTokenTotals
} from '../../../shared/agent-usage/analytics/usage-analytics-types'

export type UsageTokenTotals = AgentUsageTokenTotals

export type UsageDailyRollup = UsageTokenTotals & { day: string }

export type UsageSessionRollupInput = {
  sessionId: string
  firstTimestamp: string
  lastTimestamp: string
  primaryProjectLabel: string
  primaryModel: string | null
  eventCount: number
  totalInputTokens: number
  totalCachedInputTokens: number
  totalOutputTokens: number
  totalReasoningOutputTokens: number
  totalTokens: number
}

export type UsageSessionRollup = AgentUsageSessionRow

export function emptyUsageTotals(): UsageTokenTotals {
  return {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0
  }
}

export function addUsageTotals(target: UsageTokenTotals, row: UsageTokenTotals): void {
  target.inputTokens += row.inputTokens
  target.cachedInputTokens += row.cachedInputTokens
  target.outputTokens += row.outputTokens
  target.reasoningOutputTokens += row.reasoningOutputTokens
  target.totalTokens += row.totalTokens
}

type UsagePriceEstimate = {
  estimatedCostUsd: number | null
  hasUnpricedModels: boolean
}

export function emptyUsagePriceEstimate(): UsagePriceEstimate {
  return { estimatedCostUsd: null, hasUnpricedModels: false }
}

export function addUsagePriceEstimate(
  estimate: UsagePriceEstimate,
  model: string | null,
  cost: number | null
): void {
  if (cost !== null) {
    estimate.estimatedCostUsd = (estimate.estimatedCostUsd ?? 0) + cost
  } else if (model !== null) {
    estimate.hasUnpricedModels = true
  }
}

export function buildUsageTopKeys<Row extends { model: string | null; projectLabel: string }>(
  rows: readonly Row[],
  tokenCount: (row: Row) => number
): { topModel: string | null; topProject: string | null } {
  const byModel = new Map<string, number>()
  const byProject = new Map<string, number>()
  for (const row of rows) {
    const tokens = tokenCount(row)
    const model = row.model ?? 'Unknown model'
    byModel.set(model, (byModel.get(model) ?? 0) + tokens)
    byProject.set(row.projectLabel, (byProject.get(row.projectLabel) ?? 0) + tokens)
  }
  return { topModel: highestUsageKey(byModel), topProject: highestUsageKey(byProject) }
}

export function countUsageBreakdownSessions<Session>(
  rows: ReadonlyMap<string, { sessions: number }>,
  sessions: readonly Session[],
  sessionKeys: (session: Session) => Iterable<string>,
  distinct: boolean
): void {
  for (const session of sessions) {
    const keys = distinct ? new Set(sessionKeys(session)) : sessionKeys(session)
    for (const key of keys) {
      const row = rows.get(key)
      if (row) {
        row.sessions++
      }
    }
  }
}

export function usageSessionDurationMinutes({
  firstTimestamp,
  lastTimestamp
}: Pick<UsageSessionRollupInput, 'firstTimestamp' | 'lastTimestamp'>): number {
  return Math.max(
    0,
    Math.round((new Date(lastTimestamp).getTime() - new Date(firstTimestamp).getTime()) / 60_000)
  )
}

export function usageLocationsInScope<Location extends { worktreeId: string | null }>(
  locations: readonly Location[],
  scope: 'all' | 'mio'
): Location[] {
  return locations.filter((entry) => scope === 'all' || entry.worktreeId !== null)
}

export function usageSessionRowLocations<Location extends { worktreeId: string | null }>(
  locations: Location[],
  scope: 'all' | 'mio'
): Location[] {
  const matching = usageLocationsInScope(locations, scope)
  return matching.length > 0 ? matching : locations
}

export function buildUsageDailyPoints(
  filteredDaily: readonly (UsageTokenTotals & { day: string })[]
): UsageDailyRollup[] {
  const byDay = new Map<string, UsageDailyRollup>()
  for (const row of filteredDaily) {
    const existing = byDay.get(row.day) ?? { day: row.day, ...emptyUsageTotals() }
    addUsageTotals(existing, row)
    byDay.set(row.day, existing)
  }
  return [...byDay.values()].sort((left, right) => left.day.localeCompare(right.day))
}

export function buildUsageRecentSessions(
  filteredSessions: readonly UsageSessionRollupInput[],
  limit = 10
): UsageSessionRollup[] {
  return filteredSessions.slice(0, limit).map((session) => ({
    sessionId: session.sessionId,
    lastActiveAt: session.lastTimestamp,
    durationMinutes: usageSessionDurationMinutes(session),
    projectLabel: session.primaryProjectLabel,
    model: session.primaryModel,
    events: session.eventCount,
    inputTokens: session.totalInputTokens,
    cachedInputTokens: session.totalCachedInputTokens,
    outputTokens: session.totalOutputTokens,
    reasoningOutputTokens: session.totalReasoningOutputTokens,
    totalTokens: session.totalTokens
  }))
}
