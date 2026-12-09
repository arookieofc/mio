import type { UsageChartBucket } from './usage-daily-chart-projection'

export function formatDayRange(startDay: string, endDay: string): string {
  return startDay === endDay ? startDay : `${startDay.slice(5)}–${endDay.slice(5)}`
}

export function formatBucketRange(bucket: UsageChartBucket<unknown>): string {
  return formatDayRange(bucket.startDay, bucket.endDay)
}

/** Axis labels stay short: a week shows its start day, the tooltip and table carry the full range. */
export function formatBucketAxisLabel(bucket: UsageChartBucket<unknown>): string {
  return bucket.startDay.slice(5)
}
