import { describe, expect, it } from 'vitest'
import { defaultTokenBudgetThreshold, projectTokenBudget } from './usage-token-budget-model'

const days = [
  { day: '2026-03-02', tokens: 1_000 },
  { day: '2026-03-03', tokens: 2_000 },
  { day: '2026-03-04', tokens: 500 }
]

describe('projectTokenBudget', () => {
  it('counts only days strictly above the threshold and sums their overflow', () => {
    const projection = projectTokenBudget(days, 1_000)

    // A day equal to the threshold is not over it.
    expect(projection.exceededCount).toBe(1)
    expect(projection.overflowTokens).toBe(1_000)
    expect(projection.peakDay?.day).toBe('2026-03-03')
  })

  it('treats a zero threshold as every non-empty day overflowing by its total', () => {
    const projection = projectTokenBudget([...days, { day: '2026-03-05', tokens: 0 }], 0)

    expect(projection.exceededCount).toBe(3)
    expect(projection.overflowTokens).toBe(3_500)
  })

  it('handles empty input without inventing a peak day', () => {
    expect(projectTokenBudget([], 10_000)).toMatchObject({
      totalDays: 0,
      exceededCount: 0,
      overflowTokens: 0,
      peakDay: null
    })
  })
})

describe('defaultTokenBudgetThreshold', () => {
  it('starts below the peak so the first view shows an exceeded day', () => {
    const threshold = defaultTokenBudgetThreshold(days)

    // 75% of the peak, snapped to a readable step, so the peak day always sits above it.
    expect(threshold).toBe(1_500)
    expect(projectTokenBudget(days, threshold).exceededCount).toBeGreaterThan(0)
  })

  it('falls back to a sane default when no day has tokens', () => {
    expect(defaultTokenBudgetThreshold([])).toBe(100_000)
    expect(defaultTokenBudgetThreshold([{ day: '2026-03-02', tokens: 0 }])).toBe(100_000)
  })
})
