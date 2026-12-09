export type UsageBreakdownInputRow = {
  key: string
  label: string
  value: number
}

export type UsageBreakdownProjectedRow = UsageBreakdownInputRow & {
  rank: number
  share: number
}

export type UsageBreakdownOtherGroup = {
  count: number
  value: number
  share: number
  rows: UsageBreakdownProjectedRow[]
}

export type UsageBreakdownProjection = {
  total: number
  rows: UsageBreakdownProjectedRow[]
  other: UsageBreakdownOtherGroup | null
  isEmpty: boolean
}

function safeValue(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0
}

/** Ranks rows against every row's value, so the top slice keeps its true share of the whole. */
export function projectUsageBreakdown(
  rows: readonly UsageBreakdownInputRow[],
  limit = 5
): UsageBreakdownProjection {
  const safeLimit = Math.max(1, Math.floor(limit))
  const total = rows.reduce((sum, row) => sum + safeValue(row.value), 0)
  const ranked = rows
    .map((row) => ({ ...row, value: safeValue(row.value) }))
    .filter((row) => row.value > 0)
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      share: total > 0 ? row.value / total : 0
    }))

  const visible = ranked.slice(0, safeLimit)
  const tail = ranked.slice(safeLimit)
  const otherValue = tail.reduce((sum, row) => sum + row.value, 0)
  return {
    total,
    rows: visible,
    other:
      tail.length > 0
        ? {
            count: tail.length,
            value: otherValue,
            share: total > 0 ? otherValue / total : 0,
            rows: tail
          }
        : null,
    isEmpty: total <= 0
  }
}

/** Bar segment widths: visible rows plus one aggregate slice for the tail. */
export function usageBreakdownBarSegments(
  projection: UsageBreakdownProjection
): { key: string; share: number }[] {
  const segments = projection.rows.map((row) => ({ key: row.key, share: row.share }))
  if (projection.other) {
    segments.push({ key: 'other', share: projection.other.share })
  }
  return segments
}
