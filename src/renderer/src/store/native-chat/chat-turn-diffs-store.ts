import { computeSessionSummary } from './chat-turn-diffs-summary'
import { useCallback, useSyncExternalStore } from 'react'
import type {
  NativeChatDiffTarget,
  NativeChatTurnDiff,
  NativeChatTurnDiffSummary
} from '../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { NativeChatFileLinkContext } from '@/components/native-chat/links/actions/native-chat-file-link-context'

export type ChatTurnDiffTurnMeta = {
  turnKey: string
  turnNumber: number
  promptPreview?: string
  timestamp?: number
}

export type ChatTurnDiffSessionRecord = {
  tabId: string
  sessionId: string | null
  worktreeId: string | null
  fileLinkContext: NativeChatFileLinkContext | null
  turnOrder: readonly string[]
  turnMetaByKey: ReadonlyMap<string, ChatTurnDiffTurnMeta>
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>
  sessionSummary: NativeChatTurnDiffSummary
  latestTurnKey: string | null
  revision: number
}

export type ChatDiffRevealHandler = (target: NativeChatDiffTarget, turnKey?: string) => void

type PendingChatDiffReveal = {
  target: NativeChatDiffTarget
  turnKey?: string
}

const NOOP_SUBSCRIBE = (): (() => void) => () => {}

const recordsByTabId = new Map<string, ChatTurnDiffSessionRecord>()
const tabListeners = new Map<string, Set<() => void>>()
const worktreeListeners = new Map<string, Set<() => void>>()
const worktreeVersions = new Map<string, number>()
const chatScopeListeners = new Map<string, Set<() => void>>()
const lastFocusedChatTabIdByWorktree = new Map<string, string>()
const revealHandlersByTabId = new Map<string, ChatDiffRevealHandler>()
const pendingRevealByTabId = new Map<string, PendingChatDiffReveal>()
const subagentRevealHandlers = new Map<string, (target: NativeChatDiffTarget) => void>()
const pendingSubagentReveal = new Map<string, PendingChatDiffReveal>()
const activeChatSessionScopeWorktrees = new Set<string>()

function addListener(
  registry: Map<string, Set<() => void>>,
  key: string,
  listener: () => void
): () => void {
  let set = registry.get(key)
  if (!set) {
    set = new Set()
    registry.set(key, set)
  }
  set.add(listener)
  return () => {
    set.delete(listener)
    if (set.size === 0 && registry.get(key) === set) {
      registry.delete(key)
    }
  }
}

function notifyRegistry(registry: Map<string, Set<() => void>>, key: string): void {
  const listeners = registry.get(key)
  if (!listeners) {
    return
  }
  for (const listener of listeners) {
    listener()
  }
}

function notifyWorktree(worktreeId: string | null): void {
  if (!worktreeId) {
    return
  }
  worktreeVersions.set(worktreeId, (worktreeVersions.get(worktreeId) ?? 0) + 1)
  notifyRegistry(worktreeListeners, worktreeId)
}

function sameFileLinkContext(
  left: NativeChatFileLinkContext | null,
  right: NativeChatFileLinkContext | null
): boolean {
  return (
    left === right ||
    (!!left &&
      !!right &&
      left.worktreeId === right.worktreeId &&
      left.worktreePath === right.worktreePath &&
      left.runtimeEnvironmentId === right.runtimeEnvironmentId &&
      left.sourceTabId === right.sourceTabId &&
      left.pathBase === right.pathBase)
  )
}

export function publishChatTurnDiffs(input: {
  tabId: string
  sessionId: string | null
  worktreeId: string | null
  fileLinkContext: NativeChatFileLinkContext | null
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>
  turnMetaByKey: ReadonlyMap<string, ChatTurnDiffTurnMeta>
  latestTurnKey: string | null
}): void {
  const prev = recordsByTabId.get(input.tabId)
  if (input.turnDiffs.size === 0) {
    if (!prev) {
      return
    }
    recordsByTabId.delete(input.tabId)
    notifyRegistry(tabListeners, input.tabId)
    notifyWorktree(prev.worktreeId)
    return
  }

  if (
    prev &&
    prev.turnDiffs === input.turnDiffs &&
    prev.sessionId === input.sessionId &&
    prev.worktreeId === input.worktreeId &&
    sameFileLinkContext(prev.fileLinkContext, input.fileLinkContext) &&
    prev.latestTurnKey === input.latestTurnKey &&
    prev.turnMetaByKey === input.turnMetaByKey
  ) {
    return
  }

  const nextSummary = computeSessionSummary(input.turnDiffs, input.fileLinkContext)
  recordsByTabId.set(input.tabId, {
    ...input,
    sessionSummary: nextSummary,
    turnOrder: [...input.turnDiffs.keys()],
    revision: (prev?.revision ?? 0) + 1
  })
  notifyRegistry(tabListeners, input.tabId)
  if (prev && prev.worktreeId !== input.worktreeId) {
    notifyWorktree(prev.worktreeId)
  }
  notifyWorktree(input.worktreeId)
}

export function resetChatTurnDiffs(tabId: string) {
  const previous = recordsByTabId.get(tabId)
  if (previous) {
    recordsByTabId.delete(tabId)
    notifyRegistry(tabListeners, tabId)
    notifyWorktree(previous.worktreeId)
  }
}

export function clearChatTurnDiffsForTab(tabId: string): void {
  resetChatTurnDiffs(tabId)
  revealHandlersByTabId.delete(tabId)
  pendingRevealByTabId.delete(tabId)
  for (const registry of [pendingSubagentReveal, subagentRevealHandlers]) {
    for (const key of registry.keys()) {
      if (key.startsWith(`${tabId}\0`)) {
        registry.delete(key)
      }
    }
  }
  for (const [id, last] of lastFocusedChatTabIdByWorktree) {
    if (last === tabId) {
      lastFocusedChatTabIdByWorktree.delete(id)
      notifyWorktree(id)
    }
  }
}
export function clearChatTurnDiffsForTabs(ids: Iterable<string>): void {
  for (const id of ids) {
    clearChatTurnDiffsForTab(id)
  }
}
export function clearChatTurnDiffsForWorktree(id: string): void {
  for (const record of recordsByTabId.values()) {
    if (record.worktreeId === id) {
      clearChatTurnDiffsForTab(record.tabId)
    }
  }
  lastFocusedChatTabIdByWorktree.delete(id)
  setWorktreeSourceControlChatScopeActive(id, false)
  worktreeVersions.delete(id)
}
export function getChatTurnDiffRecord(id: string) {
  return recordsByTabId.get(id) ?? null
}
export function hasChatTurnDiffRecord(id: string) {
  return recordsByTabId.has(id)
}
export function findFallbackChatTurnDiffTabIdForWorktree(id: string) {
  for (const record of recordsByTabId.values()) {
    if (record.worktreeId === id) {
      return record.tabId
    }
  }
  return null
}
export function getLastFocusedChatTabId(id: string) {
  return lastFocusedChatTabIdByWorktree.get(id) ?? null
}
export function rememberFocusedChatTab(id: string | null, tab: string | null) {
  if (id && tab && getLastFocusedChatTabId(id) !== tab) {
    lastFocusedChatTabIdByWorktree.set(id, tab)
    notifyWorktree(id)
  }
}
export function subscribeChatTurnDiffWorktree(id: string | null, listener: () => void) {
  return id ? addListener(worktreeListeners, id, listener) : NOOP_SUBSCRIBE()
}
export function getChatTurnDiffWorktreeVersion(id: string | null) {
  return id ? (worktreeVersions.get(id) ?? 0) : 0
}
export function useChatTurnDiffRecord(id: string | null) {
  return useSyncExternalStore(
    useCallback(
      (listener) => (id ? addListener(tabListeners, id, listener) : NOOP_SUBSCRIBE()),
      [id]
    ),
    () => (id ? getChatTurnDiffRecord(id) : null)
  )
}
export function useWorktreeHasChatTurnDiffs(id: string | null) {
  return useSyncExternalStore(
    useCallback((listener) => subscribeChatTurnDiffWorktree(id, listener), [id]),
    () => Boolean(id && findFallbackChatTurnDiffTabIdForWorktree(id))
  )
}
export function setWorktreeSourceControlChatScopeActive(id: string | null, active: boolean) {
  if (!id || activeChatSessionScopeWorktrees.has(id) === active) {
    return
  }
  if (active) {
    activeChatSessionScopeWorktrees.add(id)
  } else {
    activeChatSessionScopeWorktrees.delete(id)
  }
  notifyRegistry(chatScopeListeners, id)
}
export function useWorktreeSourceControlChatScopeActive(id: string | null) {
  return useSyncExternalStore(
    useCallback(
      (listener) => (id ? addListener(chatScopeListeners, id, listener) : NOOP_SUBSCRIBE()),
      [id]
    ),
    () => Boolean(id && activeChatSessionScopeWorktrees.has(id))
  )
}
function registerReveal(
  key: string,
  handler: ChatDiffRevealHandler,
  handlers: Map<string, ChatDiffRevealHandler>,
  pending: Map<string, PendingChatDiffReveal>
) {
  handlers.set(key, handler)
  const request = pending.get(key)
  if (request) {
    pending.delete(key)
    handler(request.target, request.turnKey)
  }
  return () => {
    if (handlers.get(key) === handler) {
      handlers.delete(key)
    }
  }
}
export function registerChatDiffRevealHandler(id: string, handler: ChatDiffRevealHandler) {
  return registerReveal(id, handler, revealHandlersByTabId, pendingRevealByTabId)
}
export function registerSubagentDiffRevealHandler(
  id: string,
  agent: string,
  handler: ChatDiffRevealHandler
) {
  return registerReveal(`${id}\0${agent}`, handler, subagentRevealHandlers, pendingSubagentReveal)
}
export function dispatchChatDiffReveal(id: string, target: NativeChatDiffTarget, turnKey?: string) {
  const handler = revealHandlersByTabId.get(id)
  if (handler) {
    handler(target, turnKey)
  } else {
    pendingRevealByTabId.set(id, { target, turnKey })
  }
}
export function dispatchSubagentDiffReveal(
  id: string,
  agent: string,
  target: NativeChatDiffTarget
) {
  const key = `${id}\0${agent}`
  const handler = subagentRevealHandlers.get(key)
  if (handler) {
    handler(target)
  } else {
    pendingSubagentReveal.set(key, { target })
  }
}
