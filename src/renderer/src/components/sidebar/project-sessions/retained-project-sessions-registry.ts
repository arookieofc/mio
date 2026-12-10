import { useSyncExternalStore } from 'react'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { AgentProviderSessionMetadata } from '../../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AiVaultAgent } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { createListenerSubscription } from '../../../../../shared/events/listener-set'
import { createVoidListeners } from '../../../../../shared/events/void-listeners'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export type RetainedProjectSessionResume =
  | {
      kind: 'structured-chat'
      worktreeId: string
      sessionId: string
      agent: AgentType
      executionHostId: ExecutionHostId
    }
  | {
      kind: 'cli-terminal'
      worktreeId: string
      agent: AiVaultAgent
      providerSession: AgentProviderSessionMetadata
      cwd?: string
      executionHostId: ExecutionHostId
      title?: string
    }
  | {
      kind: 'terminal-launch'
      worktreeId: string
      agent: AgentType
      cwd?: string
      executionHostId: ExecutionHostId
      title?: string
    }

export type RetainedProjectSession = {
  paneKey: string
  thread: AgentPaneThread
  parentPaneKey?: string
  resume: RetainedProjectSessionResume
  retainedAt: number
}

const RETAINED_SESSIONS_CAP = 200
const retainedByPaneKey = new Map<string, RetainedProjectSession>()
const { listeners, notify } = createVoidListeners()
const subscribeRetained = createListenerSubscription(listeners)
let cachedSnapshot: readonly RetainedProjectSession[] = []

function refreshSnapshot(): void {
  cachedSnapshot = Array.from(retainedByPaneKey.values())
  notify()
}

function getRetainedSnapshot(): readonly RetainedProjectSession[] {
  return cachedSnapshot
}

function enforceCap(): void {
  while (retainedByPaneKey.size > RETAINED_SESSIONS_CAP) {
    const oldestKey = retainedByPaneKey.keys().next().value
    if (oldestKey === undefined) {
      break
    }
    retainedByPaneKey.delete(oldestKey)
  }
}

export function upsertRetainedProjectSession(record: RetainedProjectSession): void {
  retainedByPaneKey.delete(record.paneKey)
  retainedByPaneKey.set(record.paneKey, record)
  enforceCap()
  refreshSnapshot()
}

export function useRetainedProjectSessions(): readonly RetainedProjectSession[] {
  return useSyncExternalStore(subscribeRetained, getRetainedSnapshot, getRetainedSnapshot)
}

export function getRetainedProjectSessionsSnapshot(): readonly RetainedProjectSession[] {
  return cachedSnapshot
}

export function getRetainedProjectSession(paneKey: string): RetainedProjectSession | undefined {
  return retainedByPaneKey.get(paneKey)
}

export function removeRetainedProjectSession(paneKey: string): boolean {
  if (!retainedByPaneKey.delete(paneKey)) {
    return false
  }
  refreshSnapshot()
  return true
}

export function restoreRetainedProjectSessions(records: readonly RetainedProjectSession[]): void {
  if (records.length === 0) {
    return
  }
  for (const record of records) {
    retainedByPaneKey.set(record.paneKey, record)
  }
  enforceCap()
  refreshSnapshot()
}

export function clearRetainedProjectSessionsForTests(): void {
  if (retainedByPaneKey.size === 0) {
    return
  }
  retainedByPaneKey.clear()
  refreshSnapshot()
}
