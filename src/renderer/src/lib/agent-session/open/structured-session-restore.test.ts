import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeMobileSessionTabsResult } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { RuntimeRpcSuccess } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { useAppStore } from '@/store/index'
import { resetWebSessionTabsSyncTestState } from '@/runtime/web-session-tabs-sync/testing/web-session-tabs-sync.test-fixture'
import { refreshLocalStructuredSessionWorktreeTabs } from '@/runtime/local-structured-session-tabs-sync/inventory-refresh'
import { refreshWebRuntimeSessionTabsSnapshot } from '@/runtime/web-session-tabs-sync/inventory/web-runtime-session-snapshot'
import { callRuntimeRpc, callRuntimeRpcResponse } from '@/runtime/rpc/calls/runtime-rpc-call'
import { openExistingStructuredSession } from './open-existing-structured-session'
import { refreshStructuredSessionTabs } from './structured-session-restore'

vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({
  callRuntimeRpc: vi.fn(),
  callRuntimeRpcResponse: vi.fn()
}))

vi.mock('@/runtime/rpc/compatibility/runtime-capability-proof', () => ({
  runtimeEnvironmentSupportsCapability: vi.fn(async () => true)
}))

vi.mock('@/runtime/local-structured-session-tabs-sync/inventory-refresh', () => ({
  refreshLocalStructuredSessionWorktreeTabs: vi.fn(async () => null)
}))

vi.mock('@/runtime/web-session-tabs-sync/inventory/web-runtime-session-snapshot', () => ({
  refreshWebRuntimeSessionTabsSnapshot: vi.fn(async () => undefined)
}))

const ENV = 'tauri-local-env'
const WT = 'repo::/worktree'
const SESSION_ID = 'sess-revealed-1'
const TAB_ID = `agent-session:${SESSION_ID}`

function emptySnapshot(snapshotVersion: number): RuntimeMobileSessionTabsResult {
  return {
    worktree: WT,
    publicationEpoch: 'epoch-1',
    snapshotVersion,
    activeGroupId: null,
    activeTabId: null,
    activeTabType: null,
    tabGroups: [],
    tabs: []
  }
}

function revealedSnapshot(snapshotVersion: number): RuntimeMobileSessionTabsResult {
  return {
    worktree: WT,
    publicationEpoch: 'epoch-1',
    snapshotVersion,
    activeGroupId: 'group-1',
    activeTabId: TAB_ID,
    activeTabType: 'agent-session',
    tabGroups: [{ id: 'group-1', activeTabId: TAB_ID, tabOrder: [TAB_ID] }],
    tabs: [
      {
        type: 'agent-session',
        id: TAB_ID,
        title: 'Codex',
        sessionId: SESSION_ID,
        agent: 'codex',
        isActive: true
      }
    ]
  }
}

function okRpcResponse<T>(result: T): RuntimeRpcSuccess<T> {
  return {
    id: 'rpc-1',
    ok: true,
    result,
    _meta: { runtimeId: 'runtime-1' }
  }
}

afterEach(() => {
  vi.clearAllMocks()
  resetWebSessionTabsSyncTestState()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

describe('refreshStructuredSessionTabs & paired reveal open', () => {
  it('materializes a revealed chat tab from session.tabs.list on environment hosts without waiting for subscribeAll', async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    let revealed = false

    vi.mocked(callRuntimeRpc).mockImplementation(async (_target, method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return { location: { kind: 'chat', sessionId: SESSION_ID, worktreeId: WT } }
      }
      if (method === 'agentSession.reveal') {
        revealed = true
        return { ok: true, sessionId: SESSION_ID, workspaceId: WT, agent: 'codex' }
      }
      return undefined
    })

    let listCalls = 0
    vi.mocked(callRuntimeRpcResponse).mockImplementation(async (_target, method) => {
      if (method === 'session.tabs.list') {
        listCalls += 1
        return okRpcResponse(revealed ? revealedSnapshot(listCalls + 1) : emptySnapshot(1))
      }
      return okRpcResponse(undefined)
    })

    const present = vi.fn()
    const outcome = await openExistingStructuredSession(
      { workspaceId: WT, sessionId: SESSION_ID },
      { target: { kind: 'environment', environmentId: ENV }, present }
    )

    expect(outcome).toBe('activated')
    expect(present).toHaveBeenCalledWith(
      'activated',
      expect.objectContaining({
        kind: 'opened',
        target: expect.objectContaining({
          worktreeId: WT,
          sessionId: SESSION_ID
        })
      })
    )
    expect(useAppStore.getState().unifiedTabsByWorktree[WT]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          contentType: 'agent-session',
          entityId: SESSION_ID,
          executionHostId: `runtime:${ENV}`
        })
      ])
    )
    expect(callRuntimeRpcResponse).toHaveBeenCalledWith(
      { kind: 'environment', environmentId: ENV },
      'session.tabs.list',
      { worktree: `id:${WT}` },
      expect.any(Object)
    )
  })

  it('starts a fresh post-reveal list instead of joining a pre-reveal in-flight read', async () => {
    useAppStore.setState(useAppStore.getInitialState(), true)
    let listCalls = 0
    let releasePreRevealList!: () => void
    const preRevealListGate = new Promise<void>((resolve) => {
      releasePreRevealList = resolve
    })

    const preRevealRead = refreshStructuredSessionTabs(
      WT,
      { kind: 'environment', environmentId: ENV },
      { sessionId: SESSION_ID }
    )

    vi.mocked(callRuntimeRpc).mockImplementation(async (_target, method) => {
      if (method === 'orchestration.partyLocation' || method === 'orchestration.partyOpen') {
        return { location: { kind: 'chat', sessionId: SESSION_ID, worktreeId: WT } }
      }
      if (method === 'agentSession.reveal') {
        return { ok: true, sessionId: SESSION_ID, workspaceId: WT, agent: 'claude' }
      }
      return undefined
    })

    vi.mocked(callRuntimeRpcResponse).mockImplementation(async () => {
      listCalls += 1
      if (listCalls === 1) {
        await preRevealListGate
        return okRpcResponse(emptySnapshot(1))
      }
      return okRpcResponse({
        ...revealedSnapshot(2),
        tabs: [
          {
            type: 'agent-session',
            id: TAB_ID,
            title: 'Claude Code',
            sessionId: SESSION_ID,
            agent: 'claude',
            isActive: true
          }
        ]
      })
    })

    const present = vi.fn()
    const opening = openExistingStructuredSession(
      { workspaceId: WT, sessionId: SESSION_ID },
      { target: { kind: 'environment', environmentId: ENV }, present }
    )

    // Let pre-reveal seed finish with empty tabs so opening advances through reveal and post-reveal refresh.
    releasePreRevealList()
    await preRevealRead

    const outcome = await opening
    expect(outcome).toBe('activated')
    expect(listCalls).toBeGreaterThanOrEqual(2)
  })

  it('reaccepts current version on local hosts and refreshes full snapshot when sessionId is omitted', async () => {
    await refreshStructuredSessionTabs(WT, { kind: 'local' })
    expect(refreshLocalStructuredSessionWorktreeTabs).toHaveBeenCalledWith(WT, {
      reacceptCurrentVersion: true
    })

    await refreshStructuredSessionTabs(WT, { kind: 'environment', environmentId: ENV })
    expect(refreshWebRuntimeSessionTabsSnapshot).toHaveBeenCalledWith(ENV, WT, {
      acceptCurrentSnapshot: true,
      afterCurrentInFlight: true,
      isCurrent: undefined
    })
  })
})
