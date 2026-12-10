import { describe, expect, it } from 'vitest'
import { projectUsageBreakdown, usageBreakdownBarSegments } from './usage-breakdown-projection'
import { bucketUsageDays, bucketUsageDaysByWeek } from './usage-daily-chart-projection'

describe('projectUsageBreakdown', () => {
  it('keeps the top rows share of the whole denominator, not the shown slice', () => {
    // 60 of 300 tokens sit outside the top two; a slice-only denominator would report 37.5%.
    const projection = projectUsageBreakdown(
      [
        { key: 'a', label: 'A', value: 120 },
        { key: 'b', label: 'B', value: 120 },
        { key: 'c', label: 'C', value: 30 },
        { key: 'd', label: 'D', value: 30 }
      ],
      2
    )

    expect(projection.total).toBe(300)
    expect(projection.rows.map((row) => row.share)).toEqual([0.4, 0.4])
    expect(projection.other).toMatchObject({ count: 2, value: 60, share: 0.2 })
    expect(
      usageBreakdownBarSegments(projection).reduce((sum, segment) => sum + segment.share, 0)
    ).toBe(1)
  })

  it('rolls the long tail into one Other group and omits zero-value rows', () => {
    const projection = projectUsageBreakdown(
      [
        { key: 'a', label: 'A', value: 10 },
        { key: 'zero', label: 'Zero', value: 0 },
        { key: 'b', label: 'B', value: 10 },
        { key: 'c', label: 'C', value: 10 },
        { key: 'd', label: 'D', value: 10 },
        { key: 'e', label: 'E', value: 10 },
        { key: 'f', label: 'F', value: 5 }
      ],
      5
    )

    expect(projection.rows).toHaveLength(5)
    expect(projection.other?.rows.map((row) => row.key)).toEqual(['f'])
    expect(projection.total).toBe(55)
  })

  it('reports an empty projection when every row is zero', () => {
    const projection = projectUsageBreakdown([
      { key: 'a', label: 'A', value: 0 },
      { key: 'b', label: 'B', value: Number.NaN }
    ])

    expect(projection).toMatchObject({ total: 0, isEmpty: true, other: null })
    expect(projection.rows).toEqual([])
  })
})

describe('bucketUsageDays', () => {
  const days = Array.from({ length: 10 }, (_, index) => ({
    day: `2026-03-${String(index + 2).padStart(2, '0')}`,
    tokens: (index + 1) * 100
  }))

  it('groups Monday-start weeks and marks the trailing week that runs past today', () => {
    const weeks = bucketUsageDaysByWeek(days, '2026-03-06')

    expect(weeks).toHaveLength(2)
    expect(weeks[0]).toMatchObject({
      startDay: '2026-03-02',
      endDay: '2026-03-08',
      isIncomplete: true
    })
    expect(weeks[1]).toMatchObject({
      startDay: '2026-03-09',
      endDay: '2026-03-15',
      isIncomplete: true
    })
    expect(weeks[0].entries.map((entry) => entry.day)).toEqual([
      '2026-03-02',
      '2026-03-03',
      '2026-03-04',
      '2026-03-05',
      '2026-03-06',
      '2026-03-07',
      '2026-03-08'
    ])
  })

  it('leaves a fully elapsed week complete', () => {
    const weeks = bucketUsageDays(days, 'week', '2026-03-16')

    expect(weeks.every((week) => !week.isIncomplete)).toBe(true)
  })

  it('keeps one bucket per recorded day in day mode', () => {
    const buckets = bucketUsageDays(days, 'day', '2026-06-01')

    expect(buckets).toHaveLength(days.length)
    expect(buckets[0]).toMatchObject({ startDay: '2026-03-02', endDay: '2026-03-02' })
  })
})
