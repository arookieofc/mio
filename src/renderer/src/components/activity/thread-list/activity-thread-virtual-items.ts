import type { ActivityGroupBy } from '../../../../../shared/agent-status/presentation/agents-view-thread-filters'
import type { AgentChildRowModel } from '../../../../../shared/agent-status/presentation/agent-child-row-model'
import type { ActivityThreadGroup, AgentPaneThread } from '../threads/activity-thread-types'

/** One row of the virtualized Activity list: a group header, a thread, or an indented inline subagent. */
export type ActivityVirtualItemDescriptor =
  | { type: 'header'; group: ActivityThreadGroup }
  | {
      type: 'thread'
      thread: AgentPaneThread
      groupKey: string
      depth?: number
      childCount?: number
      childrenCollapsed?: boolean
    }
  | {
      type: 'subagent'
      key: string
      parentThread: AgentPaneThread
      model: AgentChildRowModel
      groupKey: string
      depth: number
      hasChildren: boolean
      childrenCollapsed: boolean
    }

export const ACTIVITY_HEADER_ROW_ESTIMATE = 32
export const ACTIVITY_SUBAGENT_ROW_ESTIMATE = 30
export const ACTIVITY_THREAD_ROW_COMPACT_ESTIMATE = 96
export const ACTIVITY_THREAD_ROW_FULL_ESTIMATE = 116

/**
 * Flatten grouped threads into a single virtualizable row list, honoring
 * collapsed groups (their thread rows are omitted entirely).
 */
export function buildActivityVirtualItems(args: {
  groups: readonly ActivityThreadGroup[]
  groupBy: ActivityGroupBy
  collapsedGroupKeys: ReadonlySet<string>
}): ActivityVirtualItemDescriptor[] {
  const items: ActivityVirtualItemDescriptor[] = []
  for (const group of args.groups) {
    if (args.groupBy !== 'none') {
      items.push({ type: 'header', group })
      if (args.collapsedGroupKeys.has(group.key)) {
        continue
      }
    }
    for (const thread of group.threads) {
      items.push({ type: 'thread', thread, groupKey: group.key })
    }
  }
  return items
}

/** Stable per-row key: group key for headers, item key for subagents, paneKey for threads. */
export function getActivityVirtualItemKey(item: ActivityVirtualItemDescriptor): string {
  if (item.type === 'header') {
    return `h:${item.group.key}`
  }
  if (item.type === 'subagent') {
    return `s:${item.key}`
  }
  return `t:${item.thread.paneKey}`
}

export function estimateActivityVirtualItemSize(
  item: ActivityVirtualItemDescriptor | undefined,
  compactMode: boolean
): number {
  if (!item || item.type === 'header') {
    return ACTIVITY_HEADER_ROW_ESTIMATE
  }
  if (item.type === 'subagent') {
    return ACTIVITY_SUBAGENT_ROW_ESTIMATE
  }
  return compactMode ? ACTIVITY_THREAD_ROW_COMPACT_ESTIMATE : ACTIVITY_THREAD_ROW_FULL_ESTIMATE
}

/** Index of the selected thread's row, or null; kept mounted so activation and focus survive scrolling. */
export function findActivityThreadItemIndex(
  items: readonly ActivityVirtualItemDescriptor[],
  paneKey: string | null
): number | null {
  if (paneKey === null) {
    return null
  }
  const index = items.findIndex((item) => item.type === 'thread' && item.thread.paneKey === paneKey)
  return index === -1 ? null : index
}

/** Indexes of header rows, for sticky-header resolution. */
export function getActivityHeaderItemIndexes(
  items: readonly ActivityVirtualItemDescriptor[]
): number[] {
  const indexes: number[] = []
  items.forEach((item, index) => {
    if (item.type === 'header') {
      indexes.push(index)
    }
  })
  return indexes
}
