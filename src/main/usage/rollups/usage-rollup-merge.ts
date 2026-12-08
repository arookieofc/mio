/** Combines rollups produced by separate sources (rollout files, sibling databases) of one provider. */
import {
  indexUsageSessionBreakdowns,
  usageLocationModelKey,
  type UsageSessionBreakdownIndex
} from './usage-session-breakdown-index'
import {
  usageDailyAggregateKey,
  type UsageDailyAggregate,
  type UsageMetricFold,
  type UsageSession
} from './usage-rollup-records'
import { addUsageTotals } from './usage-token-rollups'

export type UsageRollupMergeOptions<TMetric> = {
  fold: UsageMetricFold<never, TMetric>['fold']
  cloneSessionForMerge(session: UsageSession<TMetric>): UsageSession<TMetric>
}

export function mergeUsageSessions<TMetric extends object>(
  target: Map<string, UsageSession<TMetric>>,
  sessions: UsageSession<TMetric>[],
  { fold, cloneSessionForMerge }: UsageRollupMergeOptions<TMetric>
): void {
  const breakdownsBySession = new Map<string, UsageSessionBreakdownIndex<TMetric>>()
  for (const session of sessions) {
    const existing = target.get(session.sessionId)
    if (!existing) {
      target.set(session.sessionId, cloneSessionForMerge(session))
      continue
    }

    existing.firstTimestamp =
      session.firstTimestamp < existing.firstTimestamp
        ? session.firstTimestamp
        : existing.firstTimestamp
    existing.lastTimestamp =
      session.lastTimestamp > existing.lastTimestamp
        ? session.lastTimestamp
        : existing.lastTimestamp
    existing.eventCount += session.eventCount
    existing.totalInputTokens += session.totalInputTokens
    existing.totalCachedInputTokens += session.totalCachedInputTokens
    existing.totalOutputTokens += session.totalOutputTokens
    existing.totalReasoningOutputTokens += session.totalReasoningOutputTokens
    existing.totalTokens += session.totalTokens
    fold(existing, session)

    let breakdowns = breakdownsBySession.get(session.sessionId)
    if (!breakdowns) {
      breakdowns = indexUsageSessionBreakdowns(existing)
      breakdownsBySession.set(session.sessionId, breakdowns)
    }
    for (const location of session.locationBreakdown) {
      const existingLocation = breakdowns.locations.get(location.locationKey)
      if (existingLocation) {
        existingLocation.eventCount += location.eventCount
        addUsageTotals(existingLocation, location)
        fold(existingLocation, location)
      } else {
        const copy = { ...location }
        existing.locationBreakdown.push(copy)
        breakdowns.locations.set(location.locationKey, copy)
      }
    }

    for (const model of session.modelBreakdown) {
      const existingModel = breakdowns.models.get(model.modelKey)
      if (existingModel) {
        existingModel.eventCount += model.eventCount
        addUsageTotals(existingModel, model)
        fold(existingModel, model)
      } else {
        const copy = { ...model }
        existing.modelBreakdown.push(copy)
        breakdowns.models.set(model.modelKey, copy)
      }
    }

    for (const locationModel of session.locationModelBreakdown) {
      const existingLocationModel = breakdowns.locationModels.get(
        usageLocationModelKey(locationModel.locationKey, locationModel.modelKey)
      )
      if (existingLocationModel) {
        existingLocationModel.eventCount += locationModel.eventCount
        addUsageTotals(existingLocationModel, locationModel)
        fold(existingLocationModel, locationModel)
      } else {
        const copy = { ...locationModel }
        existing.locationModelBreakdown.push(copy)
        breakdowns.locationModels.set(
          usageLocationModelKey(locationModel.locationKey, locationModel.modelKey),
          copy
        )
      }
    }
  }
}

export function mergeUsageDailyAggregates<TMetric extends object>(
  target: Map<string, UsageDailyAggregate<TMetric>>,
  dailyAggregates: UsageDailyAggregate<TMetric>[],
  fold: UsageMetricFold<never, TMetric>['fold']
): void {
  for (const aggregate of dailyAggregates) {
    const key = usageDailyAggregateKey(aggregate)
    const existing = target.get(key)
    if (!existing) {
      target.set(key, { ...aggregate })
      continue
    }
    existing.eventCount += aggregate.eventCount
    addUsageTotals(existing, aggregate)
    fold(existing, aggregate)
  }
}
