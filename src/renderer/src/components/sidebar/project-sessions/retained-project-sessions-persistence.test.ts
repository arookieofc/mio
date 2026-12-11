import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestStore, seedStore } from '@/store/testing/app-store-test-fixture'
import { AcceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeTab } from '@/store/terminals/testing/terminal-tab.test-fixture'
import { makeUnifiedTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { setLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import {
  clearRetainedProjectSessionsForTests,
  getRetainedProjectSession,
  getRetainedProjectSessionsSnapshot,
  pruneRetainedProjectSessionsForWorktrees,
  reloadRetainedProjectSessionsFromStorage,
  upsertRetainedProjectSession
} from './retained-project-sessions-registry'
import {
  RETAINED_PROJECT_SESSIONS_STORAGE_KEY,
  RETAINED_SESSIONS_CAP
} from './retained-project-sessions-storage'
import {
  retainClosedAgentSessionTab,
  retainClosedTerminalAgentTab
} from './retained-project-sessions-capture'
import { includeRetainedProjectSessions } from './project-session-tabs'

let lastToastUndo: (() => void) | undefined
const activateAndRevealWorkspaceMock = vi.fn((..._args: unknown[]) => true)
const openDesktopStructuredSessionMock = vi.fn((..._args: unknown[]) =>
  Promise.resolve({ kind: 'opened' as const })
)

vi.mock('sonner', () => ({
  toast: Object.assign(
    (_message: unknown, options?: { action?: { onClick?: () => void } }) => {
      lastToastUndo = options?.action?.onClick
    },
    { info: vi.fn(), success: vi.fn(), error: vi.fn() }
  )
}))

vi.mock('@/lib/workspace/activation/worktree-activation', () => ({
  activateAndRevealWorkspace: (...args: unknown[]) => activateAndRevealWorkspaceMock(...args)
}))

vi.mock('@/lib/agent-session/open/activate-ai-vault-structured-session', () => ({
  openDesktopStructuredSession: (...args: unknown[]) => openDesktopStructuredSessionMock(...args),
  structuredSessionOpenFeedback: { gone: vi.fn() }
}))

import { reopenRetainedProjectSession } from './reopen-retained-project-session'
import { clearCompletedActivity } from '@/components/activity/thread-list/activity-clear-completed'

const worktree = makeWorktree({ id: `${TEST_REPO.id}::/repo1`, repoId: TEST_REPO.id })

function installLocalStorageMock(): Map<string, string> {
  const backing = new Map<string, string>()
  vi.stubGlobal('window', {
    localStorage: {
      get length() {
        return backing.size
      },
      clear: () => backing.clear(),
      getItem: (key: string) => backing.get(key) ?? null,
      key: (index: number) => Array.from(backing.keys())[index] ?? null,
      removeItem: (key: string) => void backing.delete(key),
      setItem: (key: string, value: string) => void backing.set(key, value)
    }
  })
  return backing
}

describe('retained project sessions persistence', () => {
  let backing: Map<string, string>

  beforeEach(() => {
    backing = installLocalStorageMock()
    lastToastUndo = undefined
    activateAndRevealWorkspaceMock.mockReset().mockReturnValue(true)
    openDesktopStructuredSessionMock.mockReset().mockResolvedValue({ kind: 'opened' })
    clearRetainedProjectSessionsForTests()
  })

  afterEach(() => {
    clearRetainedProjectSessionsForTests()
    setLocalProxyRuntimeEnvironmentId(undefined)
    vi.unstubAllGlobals()
  })

  it('persists compact entries across reload, reattaches live workspace metadata, and removes on reopen', async () => {
    const store = createTestStore()
    const chatTab = makeUnifiedTab({
      id: 'chat-1',
      entityId: 'sess-1',
      groupId: 'g-1',
      worktreeId: worktree.id,
      contentType: 'agent-session',
      agentSessionAgent: 'codex',
      label: 'Investigate history'
    })
    const cliTab = makeTab({
      id: 'tab-cli',
      worktreeId: worktree.id,
      title: 'Claude CLI',
      launchAgent: 'claude'
    })
    const paneKey = chatPaneKey('sess-1')
    seedStore(store, {
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [worktree] },
      unifiedTabsByWorktree: { [worktree.id]: [chatTab] },
      tabsByWorktree: { [worktree.id]: [cliTab] },
      agentStatusByPaneKey: new AcceptedAgentStatuses(
        new Map([
          [
            paneKey,
            {
              paneKey,
              state: 'done',
              prompt: 'Check history loss',
              updatedAt: 2000,
              stateStartedAt: 1500,
              stateHistory: [],
              agentType: 'codex',
              orchestration: {
                taskId: 'task-1',
                dispatchId: 'dispatch-1',
                parentPaneKey: 'parent-1'
              }
            }
          ],
          [
            'tab-cli:leaf-1',
            {
              paneKey: 'tab-cli:leaf-1',
              tabId: 'tab-cli',
              state: 'done',
              prompt: 'CLI work',
              updatedAt: 1900,
              stateStartedAt: 1400,
              stateHistory: [],
              agentType: 'claude',
              providerSession: { key: 'session_id', id: 'claude-1', cwd: '/repo1' }
            }
          ]
        ])
      )
    })

    retainClosedAgentSessionTab(store.getState(), chatTab, worktree.id, 3000)
    retainClosedTerminalAgentTab(store.getState(), cliTab, worktree.id, 3001)

    const persistedRaw = backing.get(RETAINED_PROJECT_SESSIONS_STORAGE_KEY)
    expect(persistedRaw).toBeTruthy()
    expect(persistedRaw).not.toContain('isMainWorktree')

    // Simulate a fresh restart by reloading directly from localStorage.
    reloadRetainedProjectSessionsFromStorage()

    const rehydratedChat = getRetainedProjectSession(paneKey)
    expect(rehydratedChat?.parentPaneKey).toBe('parent-1')
    expect(rehydratedChat?.resume).toEqual({
      kind: 'structured-chat',
      worktreeId: worktree.id,
      sessionId: 'sess-1',
      agent: 'codex',
      executionHostId: 'local'
    })

    const merged = includeRetainedProjectSessions(
      {
        repos: [TEST_REPO],
        getKnownWorktreeById: (id) => (id === worktree.id ? worktree : undefined)
      },
      [],
      getRetainedProjectSessionsSnapshot()
    )
    expect(merged.map((t) => t.paneKey)).toEqual([paneKey, 'tab-cli:leaf-1'])
    expect(merged[0]?.worktree).toBe(worktree)
    expect(merged[0]?.repo).toBe(TEST_REPO)

    // Reopen removes from memory and storage so a subsequent restart does not resurrect it.
    expect(await reopenRetainedProjectSession(paneKey)).toBe(true)
    expect(openDesktopStructuredSessionMock).toHaveBeenCalledTimes(1)
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSession(paneKey)).toBeUndefined()
    expect(getRetainedProjectSession('tab-cli:leaf-1')).toBeDefined()
  })

  it('preserves Clear completed and Undo Clear completed across restarts', () => {
    const store = createTestStore()
    const chatTab = makeUnifiedTab({
      id: 'chat-2',
      entityId: 'sess-2',
      groupId: 'g-1',
      worktreeId: worktree.id,
      contentType: 'agent-session',
      agentSessionAgent: 'claude',
      label: 'Done chat'
    })
    seedStore(store, {
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [worktree] },
      unifiedTabsByWorktree: { [worktree.id]: [chatTab] }
    })
    retainClosedAgentSessionTab(store.getState(), chatTab, worktree.id, 4000)

    const paneKey = chatPaneKey('sess-2')
    expect(clearCompletedActivity([getRetainedProjectSession(paneKey)!.thread])).toBe(true)
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSession(paneKey)).toBeUndefined()

    lastToastUndo?.()
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSession(paneKey)?.paneKey).toBe(paneKey)
  })

  it('handles corrupt storage safely, deduplicates provider sessions, caps size, and prunes removed worktrees', () => {
    backing.set(RETAINED_PROJECT_SESSIONS_STORAGE_KEY, '{not valid json')
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSessionsSnapshot()).toEqual([])

    backing.set(
      RETAINED_PROJECT_SESSIONS_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        sessions: [
          { bad: true },
          {
            paneKey: 'valid:1',
            retainedAt: 100,
            latestTimestamp: 100,
            paneTitle: 'Valid',
            responsePreview: '',
            agentType: 'claude',
            resume: {
              kind: 'cli-terminal',
              worktreeId: worktree.id,
              agent: 'claude',
              providerSession: { key: 'session_id', id: 'dup-id' },
              executionHostId: 'local'
            },
            tab: {
              id: 't1',
              worktreeId: worktree.id,
              title: 'Valid',
              customTitle: null,
              color: null,
              sortOrder: 0,
              createdAt: 100
            }
          }
        ]
      })
    )
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSessionsSnapshot().map((r) => r.paneKey)).toEqual(['valid:1'])

    const base = getRetainedProjectSession('valid:1')!
    // Same (worktreeId, providerSession.id) under a new paneKey deduplicates the older entry.
    upsertRetainedProjectSession({ ...base, paneKey: 'valid:2', retainedAt: 200 })
    expect(getRetainedProjectSessionsSnapshot().map((r) => r.paneKey)).toEqual(['valid:2'])

    // Prune respects host matching including local-proxy alias.
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    expect(
      pruneRetainedProjectSessionsForWorktrees([{ id: worktree.id, hostId: 'runtime:web-remote' }])
    ).toBe(0)
    expect(
      pruneRetainedProjectSessionsForWorktrees([
        { id: worktree.id, hostId: 'runtime:web-local-proxy' }
      ])
    ).toBe(1)
    reloadRetainedProjectSessionsFromStorage()
    expect(getRetainedProjectSessionsSnapshot()).toEqual([])

    // Cap bounds persisted storage to RETAINED_SESSIONS_CAP newest entries.
    const launchResume = {
      kind: 'terminal-launch' as const,
      worktreeId: worktree.id,
      agent: 'codex' as const,
      executionHostId: 'local' as const
    }
    for (let index = 0; index < RETAINED_SESSIONS_CAP + 15; index += 1) {
      upsertRetainedProjectSession({
        ...base,
        paneKey: `cap:${index}`,
        retainedAt: index,
        resume: launchResume
      })
    }
    reloadRetainedProjectSessionsFromStorage()
    const capped = getRetainedProjectSessionsSnapshot()
    expect(capped).toHaveLength(RETAINED_SESSIONS_CAP)
    expect(capped[0]?.paneKey).toBe('cap:15')
    expect(capped.at(-1)?.paneKey).toBe(`cap:${RETAINED_SESSIONS_CAP + 14}`)
  })
})
