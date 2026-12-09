export const USAGE_MULTI_METRIC_VIEW_WIDTH = 560
export const USAGE_MULTI_METRIC_VIEW_HEIGHT = 172
export const USAGE_MULTI_METRIC_PAD_LEFT = 16
export const USAGE_MULTI_METRIC_PAD_RIGHT = 16
export const USAGE_MULTI_METRIC_PAD_TOP = 10
export const USAGE_MULTI_METRIC_PAD_BOTTOM = 26
export const USAGE_MULTI_METRIC_CHART_WIDTH =
  USAGE_MULTI_METRIC_VIEW_WIDTH - USAGE_MULTI_METRIC_PAD_LEFT - USAGE_MULTI_METRIC_PAD_RIGHT
export const USAGE_MULTI_METRIC_CHART_HEIGHT =
  USAGE_MULTI_METRIC_VIEW_HEIGHT - USAGE_MULTI_METRIC_PAD_TOP - USAGE_MULTI_METRIC_PAD_BOTTOM

export function usageMultiMetricPointX(index: number, count: number): number {
  return count > 1
    ? USAGE_MULTI_METRIC_PAD_LEFT + (index / (count - 1)) * USAGE_MULTI_METRIC_CHART_WIDTH
    : USAGE_MULTI_METRIC_PAD_LEFT + USAGE_MULTI_METRIC_CHART_WIDTH / 2
}

export function usageMultiMetricPointY(normalized: number): number {
  return (
    USAGE_MULTI_METRIC_PAD_TOP +
    (1 - Math.min(1, Math.max(0, normalized))) * USAGE_MULTI_METRIC_CHART_HEIGHT
  )
}

/**
 * Why: one path per unbroken run; a null day ends the run so a gap never draws a false bridge,
 * and a lone point is skipped because a one-point path has nothing to stroke.
 */
export function buildUsageMultiMetricSegments(values: readonly (number | null)[]): string[] {
  const segments: string[] = []
  let current: string[] = []
  const flush = (): void => {
    if (current.length > 1) {
      segments.push(current.join(' '))
    }
    current = []
  }
  values.forEach((value, index) => {
    if (value === null) {
      flush()
      return
    }
    const x = usageMultiMetricPointX(index, values.length)
    const y = usageMultiMetricPointY(value)
    current.push(`${current.length === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
  })
  flush()
  return segments
}
