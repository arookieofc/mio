import {
  keyContextUsageRows,
  type NativeChatContextUsageSummary
} from '../../../../../shared/native-chat/native-chat-context-usage-summary'

export type NativeChatContextMapTile = {
  key: string
  kind: 'category' | 'used' | 'unaccounted' | 'free'
  /** Null for tiles the provider did not name. */
  name: string | null
  tokens: number
  /** Share of the provider's window, one decimal, as the list view shows it. */
  percentage: number
  /** Percent coordinates in the map, 0-100. */
  x: number
  y: number
  width: number
  height: number
}

export type NativeChatContextMapDeferred = {
  key: string
  name: string
  tokens: number
  /** Share of the deferred total, so the strip fills 0-100. */
  width: number
  /** Share of the provider's window. */
  percentage: number
}

export type NativeChatContextMapLayout = {
  tiles: readonly NativeChatContextMapTile[]
  deferred: readonly NativeChatContextMapDeferred[]
  countedTokens: number
  deferredTokens: number
  freeTokens: number
  totalTokens: number
}

type WeightedRow = {
  key: string
  kind: NativeChatContextMapTile['kind']
  name: string | null
  tokens: number
}

type Bounds = { x: number; y: number; width: number; height: number }

const MAP_SIZE = 100

/** Providers list the window's unused room as a category; it belongs in the map's free area. */
function isFreeSpaceRow(name: string): boolean {
  return name.trim().toLowerCase() === 'free space'
}

function safeTokens(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0
}

function percentageOfWindow(tokens: number, windowTokens: number): number {
  return windowTokens > 0 ? Math.round((tokens / windowTokens) * 1000) / 10 : 0
}

function sumTokens(rows: readonly WeightedRow[]): number {
  return rows.reduce((sum, row) => sum + row.tokens, 0)
}

/** Choose the split whose running total lands closest to half the tokens. */
function balancedSplit(rows: readonly WeightedRow[]): {
  first: readonly WeightedRow[]
  second: readonly WeightedRow[]
} {
  const total = sumTokens(rows)
  const target = total / 2
  let running = 0
  let splitAt = 1
  for (let index = 0; index < rows.length - 1 && index < 64; index += 1) {
    const next = running + rows[index].tokens
    splitAt = index + 1
    if (next >= target) {
      break
    }
    running = next
  }
  return { first: rows.slice(0, splitAt), second: rows.slice(splitAt) }
}

function layoutRows(
  rows: readonly WeightedRow[],
  bounds: Bounds,
  output: NativeChatContextMapTile[],
  windowTokens: number
): void {
  if (rows.length === 0 || bounds.width <= 0 || bounds.height <= 0) {
    return
  }
  if (rows.length === 1) {
    const row = rows[0]
    output.push({
      ...row,
      percentage: percentageOfWindow(row.tokens, windowTokens),
      ...bounds
    })
    return
  }

  const total = sumTokens(rows)
  if (total <= 0) {
    return
  }
  const { first, second } = balancedSplit(rows)
  const firstShare = sumTokens(first) / total
  if (bounds.width >= bounds.height) {
    const firstWidth = bounds.width * firstShare
    layoutRows(first, { ...bounds, width: firstWidth }, output, windowTokens)
    layoutRows(
      second,
      {
        x: bounds.x + firstWidth,
        y: bounds.y,
        width: bounds.width - firstWidth,
        height: bounds.height
      },
      output,
      windowTokens
    )
    return
  }
  const firstHeight = bounds.height * firstShare
  layoutRows(first, { ...bounds, height: firstHeight }, output, windowTokens)
  layoutRows(
    second,
    {
      x: bounds.x,
      y: bounds.y + firstHeight,
      width: bounds.width,
      height: bounds.height - firstHeight
    },
    output,
    windowTokens
  )
}

function deferredRows(
  usage: NativeChatContextUsageSummary,
  deferredTokens: number
): NativeChatContextMapDeferred[] {
  return keyContextUsageRows(usage.rows)
    .filter(({ row }) => row.deferred === true && safeTokens(row.tokens) > 0)
    .map(({ key, row }) => {
      const tokens = safeTokens(row.tokens)
      return {
        key,
        name: row.name,
        tokens,
        width: deferredTokens > 0 ? (tokens / deferredTokens) * MAP_SIZE : 0,
        percentage: percentageOfWindow(tokens, usage.windowTokens)
      }
    })
}

/**
 * Lay out counted categories, any used tokens they do not itemize, and the window they leave
 * free. Deferred rows never enter the used total, so they stay a separate strip.
 */
export function nativeChatContextMapLayout(
  usage: NativeChatContextUsageSummary
): NativeChatContextMapLayout {
  const windowTokens = safeTokens(usage.windowTokens)
  const usedTokens = safeTokens(usage.usedTokens)
  const counted = keyContextUsageRows(usage.rows)
    .filter(
      ({ row }) => row.deferred !== true && !isFreeSpaceRow(row.name) && safeTokens(row.tokens) > 0
    )
    .map(({ key, row }): WeightedRow => ({
      key,
      kind: 'category',
      name: row.name,
      tokens: safeTokens(row.tokens)
    }))
  const countedTokens = sumTokens(counted)
  const unaccounted = Math.max(0, usedTokens - countedTokens)
  const freeTokens = Math.max(0, windowTokens - Math.max(usedTokens, countedTokens))
  const rows: WeightedRow[] = [
    ...counted,
    ...(unaccounted > 0
      ? [
          {
            key: 'used:unaccounted',
            kind: countedTokens > 0 ? ('unaccounted' as const) : ('used' as const),
            name: null,
            tokens: unaccounted
          }
        ]
      : []),
    ...(freeTokens > 0
      ? [{ key: 'free:window', kind: 'free' as const, name: null, tokens: freeTokens }]
      : [])
  ].sort((left, right) => right.tokens - left.tokens || left.key.localeCompare(right.key))

  const tiles: NativeChatContextMapTile[] = []
  layoutRows(rows, { x: 0, y: 0, width: MAP_SIZE, height: MAP_SIZE }, tiles, windowTokens)
  const deferredTokenTotal = usage.rows.reduce(
    (sum, row) => sum + (row.deferred ? safeTokens(row.tokens) : 0),
    0
  )
  return {
    tiles,
    deferred: deferredRows(usage, deferredTokenTotal),
    countedTokens,
    deferredTokens: deferredTokenTotal,
    freeTokens,
    totalTokens: sumTokens(rows)
  }
}
