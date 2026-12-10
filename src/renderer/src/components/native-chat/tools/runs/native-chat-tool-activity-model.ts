import type {
  NativeChatToolCallsInspectorEntry,
  NativeChatToolCallsInspectorKind,
  NativeChatToolCallsInspectorStatus
} from './native-chat-tool-calls-inspector-model'

export const NATIVE_CHAT_TOOL_ACTIVITY_KINDS = ['mcp', 'files', 'commands', 'other'] as const
export const NATIVE_CHAT_TOOL_ACTIVITY_OUTCOMES = [
  'running',
  'completed',
  'failed',
  'interrupted',
  'unknown'
] as const

export type NativeChatToolActivityFilter = {
  kind: NativeChatToolCallsInspectorKind | null
  outcome: NativeChatToolCallsInspectorStatus | null
}

export type NativeChatToolActivityCell = {
  kind: NativeChatToolCallsInspectorKind
  outcome: NativeChatToolCallsInspectorStatus
  count: number
}

export type NativeChatToolActivityBucket = {
  index: number
  count: number
  failed: number
  running: number
  firstOrder: number | null
  lastOrder: number | null
}

export type NativeChatToolActivityMatrix = {
  cells: readonly NativeChatToolActivityCell[]
  kindTotals: Readonly<Record<NativeChatToolCallsInspectorKind, number>>
  outcomeTotals: Readonly<Record<NativeChatToolCallsInspectorStatus, number>>
  buckets: readonly NativeChatToolActivityBucket[]
  total: number
  maxCell: number
  maxBucket: number
}

const MAX_RUN_BUCKETS = 8

function cellKey(
  kind: NativeChatToolCallsInspectorKind,
  outcome: NativeChatToolCallsInspectorStatus
): string {
  return `${kind}\0${outcome}`
}

/** Count real calls in a kind × outcome matrix; run buckets keep the call order the provider reported. */
export function buildNativeChatToolActivityMatrix(
  entries: readonly NativeChatToolCallsInspectorEntry[]
): NativeChatToolActivityMatrix {
  const cellCounts = new Map<string, number>()
  const kindTotals: Record<NativeChatToolCallsInspectorKind, number> = {
    mcp: 0,
    files: 0,
    commands: 0,
    other: 0
  }
  const outcomeTotals: Record<NativeChatToolCallsInspectorStatus, number> = {
    running: 0,
    completed: 0,
    failed: 0,
    interrupted: 0,
    unknown: 0
  }

  for (const entry of entries) {
    kindTotals[entry.kind] += 1
    outcomeTotals[entry.status] += 1
    const key = cellKey(entry.kind, entry.status)
    cellCounts.set(key, (cellCounts.get(key) ?? 0) + 1)
  }

  let maxCell = 0
  const cells = NATIVE_CHAT_TOOL_ACTIVITY_KINDS.flatMap((kind) =>
    NATIVE_CHAT_TOOL_ACTIVITY_OUTCOMES.map((outcome) => {
      const count = cellCounts.get(cellKey(kind, outcome)) ?? 0
      maxCell = Math.max(maxCell, count)
      return { kind, outcome, count }
    })
  )

  const ordered = [...entries].sort((left, right) => left.order - right.order)
  const bucketCount = Math.min(MAX_RUN_BUCKETS, ordered.length)
  const buckets: NativeChatToolActivityBucket[] = Array.from(
    { length: bucketCount },
    (_, index) => ({
      index,
      count: 0,
      failed: 0,
      running: 0,
      firstOrder: null,
      lastOrder: null
    })
  )
  const windowSize = ordered.length / bucketCount
  for (const [index, entry] of ordered.entries()) {
    const bucket = buckets[Math.floor(index / windowSize)]
    if (!bucket) {
      continue
    }
    bucket.count += 1
    bucket.failed += entry.status === 'failed' ? 1 : 0
    bucket.running += entry.status === 'running' ? 1 : 0
    bucket.firstOrder = bucket.firstOrder ?? entry.order
    bucket.lastOrder = entry.order
  }

  return {
    cells,
    kindTotals,
    outcomeTotals,
    buckets,
    total: entries.length,
    maxCell,
    maxBucket: Math.max(1, ...buckets.map((bucket) => bucket.count))
  }
}

export function filterNativeChatToolActivityEntries(
  entries: readonly NativeChatToolCallsInspectorEntry[],
  filter: NativeChatToolActivityFilter | null
): NativeChatToolCallsInspectorEntry[] {
  if (!filter || (filter.kind === null && filter.outcome === null)) {
    return [...entries]
  }
  return entries.filter(
    (entry) =>
      (filter.kind === null || entry.kind === filter.kind) &&
      (filter.outcome === null || entry.status === filter.outcome)
  )
}
