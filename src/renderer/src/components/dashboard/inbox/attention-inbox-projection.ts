import type {
  AgentStatusState,
  AgentType
} from '../../../../../shared/agent-status/contracts/agent-status-types'
import { agentVerdictDisplayMark } from '../../../../../shared/agent-status/lifecycle/agent-main-agent-verdict'
import type {
  DashboardCard,
  DashboardCardHostKind,
  DashboardCardWorkspaceKind
} from '../../../../../shared/agent-status/presentation/dashboard-snapshot'
import {
  getWorktreeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { isFolderRepo } from '../../../../../shared/repository/repo-kind'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'

export type AttentionStatus = 'needs-you' | 'working' | 'failed' | 'done'
export type AwayGroup = 'needs-you' | 'failed' | 'done'
export type AttentionInboxFilter = AttentionStatus | 'all'
export type AwaySummarySurface = 'dashboard' | 'activity'

/** One agent pane as the inbox sees it; identity stays composite so hosts never collide. */
export type AttentionInboxItem = {
  id: string
  paneKey: string
  source: 'dashboard' | 'activity'
  status: AttentionStatus
  title: string
  preview: string
  askSummary?: string
  agentType: AgentType
  repoName: string
  worktreeName: string
  executionHostId?: ExecutionHostId
  hostKind?: DashboardCardHostKind
  hostLabel?: string
  workspaceKind?: DashboardCardWorkspaceKind
  /** State entry or completion time; the away cursor compares against this. */
  timestamp: number
  unseen: boolean
}

export type AwaySummaryGroups = {
  needsYou: AttentionInboxItem[]
  failed: AttentionInboxItem[]
  done: AttentionInboxItem[]
}

const STATUS_RANK: Record<AttentionStatus, number> = {
  'needs-you': 0,
  failed: 1,
  working: 2,
  done: 3
}

const HOSTLESS_KEY = 'host:unknown'

/** Composite identity keeps same pane keys on different execution hosts distinct. */
export function attentionItemKey(item: {
  paneKey: string
  executionHostId?: ExecutionHostId
}): string {
  return `${item.executionHostId ?? HOSTLESS_KEY}\u0000${item.paneKey}`
}

function newestFirst(a: AttentionInboxItem, b: AttentionInboxItem): number {
  return b.timestamp - a.timestamp
}

function sortInbox(items: AttentionInboxItem[]): AttentionInboxItem[] {
  return [...items].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || newestFirst(a, b)
  )
}

function dashboardStatus(card: DashboardCard): AttentionStatus {
  // A failed verdict keeps its summary slot even though the card stays in Done for stable columns.
  if (card.verdict === 'failed') {
    return 'failed'
  }
  if (card.bucket === 'attention') {
    return 'needs-you'
  }
  if (card.bucket === 'working') {
    return 'working'
  }
  return 'done'
}

function dashboardTitle(card: DashboardCard): string {
  return card.conversationName ?? card.task ?? card.worktreeName
}

function dashboardPreview(card: DashboardCard): string {
  return card.askSummary ?? card.lastAgentMessage ?? card.lastUserMessage ?? ''
}

function dashboardTimestamp(card: DashboardCard): number {
  return card.stateChangedAt || card.finishedAt || card.startedAt
}

export function attentionItemFromDashboardCard(card: DashboardCard): AttentionInboxItem {
  const item: AttentionInboxItem = {
    id: attentionItemKey(card),
    paneKey: card.paneKey,
    source: 'dashboard',
    status: dashboardStatus(card),
    title: dashboardTitle(card),
    preview: dashboardPreview(card),
    agentType: card.agentType,
    repoName: card.repoName,
    worktreeName: card.worktreeName,
    timestamp: dashboardTimestamp(card),
    unseen: card.unseen
  }
  const optional: Partial<AttentionInboxItem> = {}
  if (card.executionHostId !== undefined) {
    optional.executionHostId = card.executionHostId
  }
  if (card.hostKind !== undefined) {
    optional.hostKind = card.hostKind
  }
  if (card.hostLabel !== undefined) {
    optional.hostLabel = card.hostLabel
  }
  if (card.workspaceKind !== undefined) {
    optional.workspaceKind = card.workspaceKind
  }
  if (card.askSummary !== undefined) {
    optional.askSummary = card.askSummary
  }
  return { ...item, ...optional }
}

type HistoricalState = Exclude<AgentStatusState, 'working'>

function historicalVerdictState(thread: AgentPaneThread): HistoricalState | null {
  const paneState = thread.paneEntry?.state ?? thread.latestEvent?.state
  return paneState === 'blocked' || paneState === 'waiting' || paneState === 'done'
    ? paneState
    : null
}

function activityStatus(thread: AgentPaneThread): AttentionStatus {
  const entry = thread.currentAgentEntry ?? thread.paneEntry ?? thread.latestEvent?.entry
  if (entry && agentVerdictDisplayMark(entry) === 'failed') {
    return 'failed'
  }
  const state = thread.currentAgentState ?? historicalVerdictState(thread)
  if (state === 'blocked' || state === 'waiting') {
    return 'needs-you'
  }
  // Monitoring and unverifiable rows are live work, not inbox news.
  if (state === 'working' || state === 'monitoring') {
    return 'working'
  }
  return 'done'
}

function hostKindFor(executionHostId: ExecutionHostId): DashboardCardHostKind {
  if (executionHostId.startsWith('ssh:')) {
    return 'ssh'
  }
  return executionHostId.startsWith('runtime:') ? 'remote' : 'local'
}

export function attentionItemFromActivityThread(
  thread: AgentPaneThread,
  defaultHostId: ExecutionHostId
): AttentionInboxItem {
  const executionHostId = getWorktreeExecutionHostId(
    thread.worktree,
    thread.repo ?? undefined,
    defaultHostId
  )
  return {
    id: attentionItemKey({ paneKey: thread.paneKey, executionHostId }),
    paneKey: thread.paneKey,
    source: 'activity',
    status: activityStatus(thread),
    title: thread.paneTitle,
    preview: thread.responsePreview,
    agentType: thread.agentType,
    repoName: thread.repo?.displayName ?? thread.worktree.displayName,
    worktreeName: thread.worktree.displayName,
    executionHostId,
    hostKind: hostKindFor(executionHostId),
    workspaceKind: thread.repo && isFolderRepo(thread.repo) ? 'folder' : 'worktree',
    timestamp: thread.latestTimestamp,
    unseen: thread.unread
  }
}

/** Keep the newest row per composite pane identity; idle cards carry no inbox news. */
export function dedupeAttentionItems(items: AttentionInboxItem[]): AttentionInboxItem[] {
  const byKey = new Map<string, AttentionInboxItem>()
  for (const item of items) {
    const existing = byKey.get(item.id)
    if (!existing || item.timestamp > existing.timestamp) {
      byKey.set(item.id, item)
    }
  }
  return [...byKey.values()]
}

export function buildAttentionInboxItems(
  cards: readonly DashboardCard[],
  threads: readonly AgentPaneThread[] = [],
  defaultHostId: ExecutionHostId = 'local'
): AttentionInboxItem[] {
  const items = [
    ...cards.filter((card) => card.bucket !== 'idle').map(attentionItemFromDashboardCard),
    ...threads.map((thread) => attentionItemFromActivityThread(thread, defaultHostId))
  ]
  return sortInbox(dedupeAttentionItems(items))
}

/** Recapping needs a real cursor; without one, only unacknowledged news counts as unseen. */
function recapVisible(item: AttentionInboxItem, seenAt: number | null): boolean {
  return item.unseen || (seenAt !== null && item.timestamp > seenAt)
}

/** Needs-you rows never age out; failures and completions follow the real seen cursor. */
export function buildAwaySummaryGroups(
  items: readonly AttentionInboxItem[],
  seenAt: number | null
): AwaySummaryGroups {
  const deduped = dedupeAttentionItems([...items])
  const needsYou: AttentionInboxItem[] = []
  const failed: AttentionInboxItem[] = []
  const done: AttentionInboxItem[] = []
  for (const item of deduped) {
    if (item.status === 'needs-you') {
      needsYou.push(item)
    } else if (item.status === 'failed' && recapVisible(item, seenAt)) {
      failed.push(item)
    } else if (item.status === 'done' && recapVisible(item, seenAt)) {
      done.push(item)
    }
  }
  return {
    needsYou: needsYou.sort(newestFirst),
    failed: failed.sort(newestFirst),
    done: done.sort(newestFirst)
  }
}

export function awaySummaryGroupsAreEmpty(groups: AwaySummaryGroups): boolean {
  return groups.needsYou.length + groups.failed.length + groups.done.length === 0
}

function inboxSearchText(item: AttentionInboxItem): string {
  return [
    item.title,
    item.preview,
    item.askSummary,
    item.repoName,
    item.worktreeName,
    item.agentType,
    item.hostLabel,
    item.paneKey
  ]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join(' ')
    .toLowerCase()
}

export function filterAttentionInboxItems(
  items: readonly AttentionInboxItem[],
  query: string,
  status: AttentionInboxFilter
): AttentionInboxItem[] {
  const normalized = query.trim().toLowerCase()
  return items.filter(
    (item) =>
      (status === 'all' || item.status === status) &&
      (normalized.length === 0 || inboxSearchText(item).includes(normalized))
  )
}

export function countAttentionInboxStatuses(
  items: readonly AttentionInboxItem[]
): Record<AttentionStatus, number> {
  const counts: Record<AttentionStatus, number> = {
    'needs-you': 0,
    working: 0,
    failed: 0,
    done: 0
  }
  for (const item of items) {
    counts[item.status] += 1
  }
  return counts
}
