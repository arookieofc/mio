import { replaceRecordEntries } from '@/store/record-transitions/keyed-record-transitions'
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../../shared/identifiers/non-secure-context-uuid'
import type { TerminalSlice, TerminalStoreGet, TerminalStoreSet } from '../../terminal-state'

type TabStartupCommand = TerminalSlice['pendingStartupByTabId'][string]

export function normalizeTabStartupCommand(startup: TabStartupCommand): TabStartupCommand {
  // Why: launchToken is only meaningful for tracked launch-config reuse; plain startup commands must not mint a synthetic token.
  const launchToken = startup.launchConfig
    ? (startup.launchToken ?? createBrowserUuid())
    : undefined
  return {
    ...startup,
    ...(launchToken ? { launchToken } : {})
  }
}

export function createTerminalStartupQueueActions(
  set: TerminalStoreSet,
  get: TerminalStoreGet
): Pick<
  TerminalSlice,
  | 'queueTabStartupCommand'
  | 'queueTabInitialCwd'
  | 'consumeTabInitialCwd'
  | 'consumeTabStartupCommand'
  | 'queueTabIssueCommandSplit'
  | 'consumeTabIssueCommandSplit'
  | 'consumePendingSnapshot'
  | 'consumePendingColdRestore'
> {
  const consumePending = <Value>(
    pendingById: Record<string, Value>,
    id: string,
    commit: (next: Record<string, Value>) => void
  ): Value | null => {
    const pending = pendingById[id]
    if (!pending) {
      return null
    }
    const next = { ...pendingById }
    delete next[id]
    commit(next)
    return pending
  }

  return {
    queueTabStartupCommand: (tabId, startup) => {
      const normalized = normalizeTabStartupCommand(startup)
      set((s) => ({
        pendingStartupByTabId: replaceRecordEntries(s.pendingStartupByTabId, [[tabId, normalized]])
      }))
    },
    queueTabInitialCwd: (tabId, cwd) => {
      set((s) => ({
        pendingInitialCwdByTabId: {
          ...s.pendingInitialCwdByTabId,
          [tabId]: cwd
        }
      }))
    },
    consumeTabInitialCwd: (tabId) =>
      consumePending(get().pendingInitialCwdByTabId, tabId, (pendingInitialCwdByTabId) =>
        set({ pendingInitialCwdByTabId })
      ),
    consumeTabStartupCommand: (tabId, expected) => {
      const pending = get().pendingStartupByTabId[tabId]
      // Why identity, not equality: the one-shot settle must only spend the exact captured
      // startup; a newer queued command for the same tab is someone else's to consume.
      if (!pending || (expected && pending !== expected)) {
        return null
      }
      set((s) => {
        if (s.pendingStartupByTabId[tabId] !== pending) {
          return s
        }
        return {
          pendingStartupByTabId: replaceRecordEntries<TabStartupCommand>(s.pendingStartupByTabId, [
            [tabId, null]
          ])
        }
      })
      return pending
    },
    queueTabIssueCommandSplit: (tabId, issueCommand) => {
      set((s) => ({
        pendingIssueCommandSplitByTabId: {
          ...s.pendingIssueCommandSplitByTabId,
          [tabId]: issueCommand
        }
      }))
    },
    consumeTabIssueCommandSplit: (tabId) =>
      consumePending(
        get().pendingIssueCommandSplitByTabId,
        tabId,
        (pendingIssueCommandSplitByTabId) => set({ pendingIssueCommandSplitByTabId })
      ),
    consumePendingSnapshot: (ptyId) =>
      consumePending(get().pendingSnapshotByPtyId, ptyId, (pendingSnapshotByPtyId) =>
        set({ pendingSnapshotByPtyId })
      ),
    consumePendingColdRestore: (ptyId) =>
      consumePending(get().pendingColdRestoreByPtyId, ptyId, (pendingColdRestoreByPtyId) =>
        set({ pendingColdRestoreByPtyId })
      )
  }
}
