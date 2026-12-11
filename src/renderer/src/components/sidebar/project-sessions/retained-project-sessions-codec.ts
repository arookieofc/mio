import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { TuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent'
import type { AgentProviderSessionMetadata } from '../../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { AgentChildWorkView } from '../../../../../shared/agent-status/child-work/agent-status-child-work-view'
import type {
  AgentStatusEntry,
  AgentStatusOrchestrationContext,
  AgentType
} from '../../../../../shared/agent-status/contracts/agent-status-types'
import type {
  RetainedProjectSession,
  RetainedProjectSessionResume
} from './retained-project-sessions-registry'

export const MAX_RETAINED_TITLE_CHARS = 240
export const MAX_RETAINED_PREVIEW_CHARS = 320
export const MAX_RETAINED_CHILDREN = 24

export type PersistedRetainedTab = {
  id: string
  worktreeId: string
  title: string
  customTitle: string | null
  generatedTitle?: string | null
  color: string | null
  isPinned?: boolean
  sortOrder: number
  createdAt: number
  launchAgent?: TuiAgent
}

export type PersistedRetainedEntry = {
  paneKey: string
  agentType: AgentType
  updatedAt: number
  stateStartedAt: number
  prompt?: string
  orchestration?: AgentStatusOrchestrationContext
  providerSession?: AgentProviderSessionMetadata
  children?: AgentChildWorkView[]
  subagents?: AgentStatusEntry['subagents']
}

export type PersistedRetainedRecord = {
  paneKey: string
  parentPaneKey?: string
  retainedAt: number
  resume: RetainedProjectSessionResume
  paneTitle: string
  responsePreview: string
  latestTimestamp: number
  agentType: AgentType
  isUnreportedSession?: true
  tab: PersistedRetainedTab
  paneEntry?: PersistedRetainedEntry
}

export const clampRetainedString = (value: string, maxChars: number): string =>
  value.length > maxChars ? value.slice(0, maxChars) : value

export function serializeRetainedProjectSession(
  record: RetainedProjectSession
): PersistedRetainedRecord {
  const { thread, resume } = record
  const entry = thread.paneEntry
  const serializedEntry: PersistedRetainedEntry | undefined = entry
    ? {
        paneKey: entry.paneKey,
        agentType: entry.agentType ?? thread.agentType,
        updatedAt: entry.updatedAt,
        stateStartedAt: entry.stateStartedAt,
        ...(entry.prompt
          ? { prompt: clampRetainedString(entry.prompt, MAX_RETAINED_PREVIEW_CHARS) }
          : {}),
        ...(entry.orchestration ? { orchestration: entry.orchestration } : {}),
        ...(entry.providerSession ? { providerSession: entry.providerSession } : {}),
        ...(entry.children?.length
          ? { children: entry.children.slice(0, MAX_RETAINED_CHILDREN) }
          : {}),
        ...(entry.subagents?.length
          ? { subagents: entry.subagents.slice(0, MAX_RETAINED_CHILDREN) }
          : {})
      }
    : undefined
  return {
    paneKey: record.paneKey,
    ...(record.parentPaneKey ? { parentPaneKey: record.parentPaneKey } : {}),
    retainedAt: record.retainedAt,
    resume,
    paneTitle: clampRetainedString(thread.paneTitle, MAX_RETAINED_TITLE_CHARS),
    responsePreview: clampRetainedString(thread.responsePreview, MAX_RETAINED_PREVIEW_CHARS),
    latestTimestamp: thread.latestTimestamp,
    agentType: thread.agentType,
    ...(thread.isUnreportedSession ? { isUnreportedSession: true as const } : {}),
    tab: {
      id: thread.tab.id,
      worktreeId: thread.tab.worktreeId,
      title: clampRetainedString(thread.tab.title, MAX_RETAINED_TITLE_CHARS),
      customTitle: thread.tab.customTitle
        ? clampRetainedString(thread.tab.customTitle, MAX_RETAINED_TITLE_CHARS)
        : null,
      ...(thread.tab.generatedTitle
        ? {
            generatedTitle: clampRetainedString(thread.tab.generatedTitle, MAX_RETAINED_TITLE_CHARS)
          }
        : {}),
      color: thread.tab.color,
      ...(thread.tab.isPinned ? { isPinned: true } : {}),
      sortOrder: thread.tab.sortOrder,
      createdAt: thread.tab.createdAt,
      ...(thread.tab.launchAgent && isTuiAgent(thread.tab.launchAgent)
        ? { launchAgent: thread.tab.launchAgent }
        : {})
    },
    ...(serializedEntry ? { paneEntry: serializedEntry } : {})
  }
}
