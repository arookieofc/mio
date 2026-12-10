export type TokenBudgetDayInput = { day: string; tokens: number }

export type TokenBudgetDay = TokenBudgetDayInput & {
  threshold: number
  overflow: number
  exceeded: boolean
}

export type TokenBudgetProjection = {
  threshold: number
  totalDays: number
  exceededCount: number
  overflowTokens: number
  peakDay: TokenBudgetDay | null
  days: TokenBudgetDay[]
}

function normalizeThreshold(threshold: number): number {
  return Number.isFinite(threshold) ? Math.max(0, threshold) : 0
}

/** What-if view of past days against a chosen threshold; equal to it is not exceeded. */
export function projectTokenBudget(
  days: readonly TokenBudgetDayInput[],
  threshold: number
): TokenBudgetProjection {
  const safeThreshold = normalizeThreshold(threshold)
  const projected = [...days]
    .sort((left, right) => left.day.localeCompare(right.day))
    .map(({ day, tokens }) => {
      const safeTokens = Number.isFinite(tokens) && tokens > 0 ? tokens : 0
      return {
        day,
        tokens: safeTokens,
        threshold: safeThreshold,
        overflow: Math.max(0, safeTokens - safeThreshold),
        exceeded: safeTokens > safeThreshold
      }
    })
  let overflowTokens = 0
  let exceededCount = 0
  let peakDay: TokenBudgetDay | null = null
  for (const day of projected) {
    overflowTokens += day.overflow
    if (day.exceeded) {
      exceededCount += 1
    }
    if (!peakDay || day.tokens > peakDay.tokens) {
      peakDay = day
    }
  }
  return {
    threshold: safeThreshold,
    totalDays: projected.length,
    exceededCount,
    overflowTokens,
    peakDay,
    days: projected
  }
}

/** Starts the slider near the busiest day so the first render shows a meaningful split. */
export function defaultTokenBudgetThreshold(days: readonly TokenBudgetDayInput[]): number {
  let peak = 0
  for (const day of days) {
    if (Number.isFinite(day.tokens) && day.tokens > peak) {
      peak = day.tokens
    }
  }
  if (peak <= 0) {
    return 100_000
  }
  // Why: a step one power of ten below the peak keeps the starting value readable without touching it.
  const step = 10 ** Math.max(0, Math.floor(Math.log10(peak)) - 1)
  return Math.max(step, Math.round((peak * 0.75) / step) * step)
}
