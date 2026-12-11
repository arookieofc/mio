import { useSyncExternalStore } from 'react'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { AgentProviderSessionMetadata } from '../../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { AgentType } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AiVaultAgent } from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import { createListenerSubscription } from '../../../../../shared/events/listener-set'
import { createVoidListeners } from '../../../../../shared/events/void-listeners'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { isSameOrLocalProxyExecutionHost } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import {
  clearPersistedRetainedProjectSessions,
  RETAINED_SESSIONS_CAP,
  readPersistedRetainedProjectSessions,
  writePersistedRetainedProjectSessions
} from './retained-project-sessions-storage'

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

const retainedByPaneKey = new Map<string, RetainedProjectSession>()
const { listeners, notify } = createVoidListeners()
const subscribeRetained = createListenerSubscription(listeners)
let cachedSnapshot: readonly RetainedProjectSession[] = []

function refreshSnapshot(persist = true): void {
  cachedSnapshot = Array.from(retainedByPaneKey.values())
  if (persist) {
    writePersistedRetainedProjectSessions(cachedSnapshot)
  }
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

function insertRetainedRecord(record: RetainedProjectSession): void {
  retainedByPaneKey.delete(record.paneKey)
  if (record.resume.kind === 'cli-terminal') {
    const providerId = record.resume.providerSession.id
    for (const [existingKey, existing] of retainedByPaneKey) {
      if (
        existing.resume.kind === 'cli-terminal' &&
        existing.resume.worktreeId === record.resume.worktreeId &&
        existing.resume.providerSession.id === providerId
      ) {
        retainedByPaneKey.delete(existingKey)
      }
    }
  }
  retainedByPaneKey.set(record.paneKey, record)
}

export function reloadRetainedProjectSessionsFromStorage(): void {
  retainedByPaneKey.clear()
  for (const record of readPersistedRetainedProjectSessions()) {
    insertRetainedRecord(record)
  }
  enforceCap()
  refreshSnapshot(false)
}

reloadRetainedProjectSessionsFromStorage()

export function upsertRetainedProjectSession(record: RetainedProjectSession): void {
  insertRetainedRecord(record)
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

export function removeRetainedProjectSessions(paneKeys: readonly string[]): number {
  let removed = 0
  for (const paneKey of paneKeys) {
    if (retainedByPaneKey.delete(paneKey)) {
      removed += 1
    }
  }
  if (removed > 0) {
    refreshSnapshot()
  }
  return removed
}

export function pruneRetainedProjectSessionsForWorktrees(
  targets: readonly { id: string; hostId?: ExecutionHostId }[]
): number {
  if (targets.length === 0 || retainedByPaneKey.size === 0) {
    return 0
  }
  let removed = 0
  for (const [paneKey, record] of retainedByPaneKey) {
    const matched = targets.some(
      (target) =>
        target.id === record.resume.worktreeId &&
        (!target.hostId ||
          isSameOrLocalProxyExecutionHost(record.resume.executionHostId, target.hostId))
    )
    if (matched) {
      retainedByPaneKey.delete(paneKey)
      removed += 1
    }
  }
  if (removed > 0) {
    refreshSnapshot()
  }
  return removed
}

export function restoreRetainedProjectSessions(records: readonly RetainedProjectSession[]): void {
  if (records.length === 0) {
    return
  }
  for (const record of records) {
    insertRetainedRecord(record)
  }
  enforceCap()
  refreshSnapshot()
}

export function clearRetainedProjectSessionsForTests(): void {
  retainedByPaneKey.clear()
  clearPersistedRetainedProjectSessions()
  refreshSnapshot(false)
}
