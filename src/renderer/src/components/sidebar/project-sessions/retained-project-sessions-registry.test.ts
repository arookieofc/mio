import { afterEach, describe, expect, it } from 'vitest'
import { createTestStore, seedStore } from '@/store/testing/app-store-test-fixture'
import { AcceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import { TEST_REPO } from '@/store/repos/repo.test-fixture'
import { makeTab } from '@/store/terminals/testing/terminal-tab.test-fixture'
import { makeUnifiedTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import {
  clearRetainedProjectSessionsForTests,
  getRetainedProjectSession,
  getRetainedProjectSessionsSnapshot,
  removeRetainedProjectSession,
  restoreRetainedProjectSessions
} from './retained-project-sessions-registry'
import {
  retainClosedAgentSessionTab,
  retainClosedTerminalAgentTab
} from './retained-project-sessions-capture'
import { includeRetainedProjectSessions } from './project-session-tabs'

const worktree = makeWorktree({ id: `${TEST_REPO.id}::/repo1`, repoId: TEST_REPO.id })

function statusEntry(overrides: Partial<AgentStatusEntry> = {}): AgentStatusEntry {
  return {
    paneKey: 'pane-1',
    state: 'working',
    workingMode: 'monitoring',
    prompt: 'Fix sidebar session retention',
    updatedAt: 500,
    stateStartedAt: 100,
    stateHistory: [],
    agentType: 'claude',
    mainAgent: { state: 'working', stateStartedAt: 100 },
    children: [
      {
        id: 'child-1',
        kind: 'agent',
        state: 'working',
        membership: 'live',
        name: 'Research',
        observedAt: 400,
        firstObservedAt: 300,
        stoppable: true,
        invocation: { invocationId: 'inv-1', generation: 1 }
      }
    ],
    ...overrides
  }
}

afterEach(() => {
  clearRetainedProjectSessionsForTests()
})

describe('retained project sessions registry', () => {
  it('captures closed structured-chat tabs, settles running state, and keeps orchestration lineage', () => {
    const store = createTestStore()
    const chatTab = makeUnifiedTab({
      id: 'chat-tab-1',
      entityId: 'session-1',
      groupId: 'g-1',
      worktreeId: worktree.id,
      contentType: 'agent-session',
      agentSessionAgent: 'codex',
      label: 'Refactor store'
    })
    const paneKey = chatPaneKey('session-1')
    seedStore(store, {
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [worktree] },
      unifiedTabsByWorktree: { [worktree.id]: [chatTab] },
      agentStatusByPaneKey: new AcceptedAgentStatuses(
        new Map([
          [
            paneKey,
            statusEntry({
              paneKey,
              agentType: 'codex',
              orchestration: { taskId: 't-1', dispatchId: 'd-1', parentPaneKey: 'parent-pane' }
            })
          ]
        ])
      )
    })

    retainClosedAgentSessionTab(store.getState(), chatTab, worktree.id, 1000)

    const retained = getRetainedProjectSession(paneKey)
    expect(retained).toBeDefined()
    expect(retained?.resume).toMatchObject({
      kind: 'structured-chat',
      worktreeId: worktree.id,
      sessionId: 'session-1',
      agent: 'codex'
    })
    expect(retained?.parentPaneKey).toBe('parent-pane')
    expect(retained?.thread.isRetainedClosedSession).toBe(true)
    expect(retained?.thread.currentAgentState).toBeNull()
    expect(retained?.thread.paneEntry?.state).toBe('done')
    expect(retained?.thread.paneEntry?.workingMode).toBeUndefined()
    expect(retained?.thread.paneEntry?.mainAgent?.state).toBe('done')
    expect(retained?.thread.paneEntry?.children?.[0]).toMatchObject({
      state: 'done',
      membership: 'settled',
      stoppable: false
    })
  })

  it('captures CLI and launch-only agent terminal tabs while ignoring plain shells', () => {
    const store = createTestStore()
    const cliTab = makeTab({
      id: 'tab-cli',
      worktreeId: worktree.id,
      title: 'Claude',
      launchAgent: 'claude'
    })
    const shellTab = makeTab({ id: 'tab-shell', worktreeId: worktree.id, title: 'PowerShell' })
    const launchOnlyTab = makeTab({
      id: 'tab-launch',
      worktreeId: worktree.id,
      title: 'Codex',
      launchAgent: 'codex'
    })

    seedStore(store, {
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [worktree] },
      tabsByWorktree: { [worktree.id]: [cliTab, shellTab, launchOnlyTab] },
      agentStatusByPaneKey: new AcceptedAgentStatuses(
        new Map([
          [
            'tab-cli:leaf-1',
            statusEntry({
              paneKey: 'tab-cli:leaf-1',
              tabId: 'tab-cli',
              agentType: 'claude',
              providerSession: {
                key: 'session_id',
                id: 'claude-sess-42',
                cwd: '/repo1',
                transcriptPath: '/tmp/claude-sess-42.jsonl'
              }
            })
          ]
        ])
      )
    })

    retainClosedTerminalAgentTab(store.getState(), shellTab, worktree.id, 1000)
    expect(getRetainedProjectSessionsSnapshot()).toHaveLength(0)

    retainClosedTerminalAgentTab(store.getState(), cliTab, worktree.id, 1000)
    retainClosedTerminalAgentTab(store.getState(), launchOnlyTab, worktree.id, 1001)

    expect(getRetainedProjectSession('tab-cli:leaf-1')?.resume).toMatchObject({
      kind: 'cli-terminal',
      agent: 'claude',
      providerSession: { id: 'claude-sess-42', transcriptPath: '/tmp/claude-sess-42.jsonl' }
    })
    expect(getRetainedProjectSession('session-tab:tab-launch')?.resume).toMatchObject({
      kind: 'terminal-launch',
      agent: 'codex'
    })
  })

  it('deduplicates against live paneKey and providerSession.id, prunes missing workspaces, and round-trips restore', () => {
    const store = createTestStore()
    const missingWorktree = makeWorktree({ id: 'removed-wt', repoId: TEST_REPO.id })
    const tabCli = makeTab({
      id: 'tab-cli',
      worktreeId: worktree.id,
      title: 'Claude',
      launchAgent: 'claude'
    })
    const tabMissing = makeTab({
      id: 'tab-missing',
      worktreeId: missingWorktree.id,
      title: 'Removed',
      launchAgent: 'claude'
    })
    const tabKept = makeTab({
      id: 'tab-kept',
      worktreeId: worktree.id,
      title: 'Kept agent',
      launchAgent: 'codex'
    })

    seedStore(store, {
      repos: [TEST_REPO],
      worktreesByRepo: { [TEST_REPO.id]: [worktree, missingWorktree] },
      tabsByWorktree: { [worktree.id]: [tabCli, tabKept], [missingWorktree.id]: [tabMissing] },
      agentStatusByPaneKey: new AcceptedAgentStatuses(
        new Map([
          [
            'tab-cli:leaf-1',
            statusEntry({
              paneKey: 'tab-cli:leaf-1',
              tabId: 'tab-cli',
              providerSession: { key: 'session_id', id: 'shared-provider-id' },
              updatedAt: 300
            })
          ],
          [
            'tab-kept:leaf-1',
            statusEntry({
              paneKey: 'tab-kept:leaf-1',
              tabId: 'tab-kept',
              agentType: 'codex',
              updatedAt: 200
            })
          ]
        ])
      )
    })

    retainClosedTerminalAgentTab(store.getState(), tabCli, worktree.id, 1000)
    retainClosedTerminalAgentTab(store.getState(), tabMissing, missingWorktree.id, 1001)
    retainClosedTerminalAgentTab(store.getState(), tabKept, worktree.id, 1002)

    const liveResumedThread: AgentPaneThread = {
      paneKey: 'tab-resumed:leaf-9',
      paneTitle: 'Resumed Claude',
      worktree,
      repo: TEST_REPO,
      tab: makeTab({ id: 'tab-resumed', worktreeId: worktree.id }),
      agentType: 'claude',
      currentAgentState: 'working',
      currentAgentEntry: statusEntry({
        paneKey: 'tab-resumed:leaf-9',
        providerSession: { key: 'session_id', id: 'shared-provider-id' }
      }),
      responsePreview: '',
      latestTimestamp: 100,
      latestEvent: null,
      events: [],
      unread: false
    }

    const merged = includeRetainedProjectSessions(
      {
        getKnownWorktreeById: (id) => (id === worktree.id ? worktree : undefined)
      },
      [liveResumedThread],
      getRetainedProjectSessionsSnapshot()
    )

    expect(merged.map((thread) => thread.paneKey)).toEqual([
      'tab-kept:leaf-1',
      'tab-resumed:leaf-9'
    ])

    const keptRecord = getRetainedProjectSession('tab-kept:leaf-1')!
    expect(removeRetainedProjectSession('tab-kept:leaf-1')).toBe(true)
    expect(getRetainedProjectSession('tab-kept:leaf-1')).toBeUndefined()

    restoreRetainedProjectSessions([keptRecord])
    expect(getRetainedProjectSession('tab-kept:leaf-1')?.paneKey).toBe('tab-kept:leaf-1')
  })
})
