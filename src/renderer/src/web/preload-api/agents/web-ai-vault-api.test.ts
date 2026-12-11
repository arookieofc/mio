import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { setLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'

const callRuntimeResultMock = vi.fn()
const callRuntimeEnvelopeMock = vi.fn()
const assertEnvironmentPairingMock = vi.fn()
const activeEnvironmentRef = {
  current: {
    id: 'web-local-proxy',
    createdAt: 1000,
    pairingRevision: 42
  }
}

vi.mock('../../runtime/client/web-runtime-calls', () => ({
  assertEnvironmentPairing: (...args: unknown[]) => assertEnvironmentPairingMock(...args),
  callRuntimeResult: (...args: unknown[]) => callRuntimeResultMock(...args),
  callRuntimeEnvelope: (...args: unknown[]) => callRuntimeEnvelopeMock(...args)
}))

vi.mock('../../runtime/client/web-runtime-session', () => ({
  requireActiveEnvironment: () => activeEnvironmentRef.current
}))

import { createWebAiVaultApi } from './web-ai-vault-api'

describe('web AiVault local-proxy equivalence and remote isolation', () => {
  beforeEach(() => {
    callRuntimeResultMock.mockReset()
    callRuntimeEnvelopeMock.mockReset()
    assertEnvironmentPairingMock.mockReset()
    activeEnvironmentRef.current = { id: 'web-local-proxy', createdAt: 1000, pairingRevision: 42 }
    setLocalProxyRuntimeEnvironmentId(undefined)
  })

  afterEach(() => {
    setLocalProxyRuntimeEnvironmentId(undefined)
  })

  it('routes local scope to the active Tauri local-proxy runtime across list, titles, search, handoff, and delete', async () => {
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    callRuntimeResultMock.mockImplementation((method: string) => {
      if (method === 'aiVault.listSessions') {
        return Promise.resolve({
          sessions: [{ id: 's-1', executionHostId: 'runtime:web-local-proxy' }],
          issues: [],
          scannedAt: '2026-12-11T00:00:00.000Z'
        })
      }
      if (method === 'aiVault.resolveSessionTitles') {
        return Promise.resolve({ titles: [{ key: 'k-1', title: 'Restored title' }] })
      }
      if (method === 'aiVault.searchSessions') {
        return Promise.resolve({
          kind: 'results',
          hits: [],
          page: { cursor: null, hasMore: false },
          generation: 1,
          truncated: { candidates: false, snippets: 0, query: false, freshness: false },
          durationMs: 2
        })
      }
      if (method === 'aiVault.searchStatus') {
        return Promise.resolve({
          enabled: true,
          phase: 'current',
          filesIndexed: 12,
          filesDue: 0,
          filesFailed: 0,
          degradedRoots: [],
          lastReconcileAt: null,
          lastSweepCompletedAt: null,
          generation: 1
        })
      }
      if (method === 'aiVault.prepareSessionHandoff') {
        return Promise.resolve({ transcriptPath: '/tmp/handoff.md' })
      }
      return Promise.resolve({})
    })
    callRuntimeEnvelopeMock.mockResolvedValue({
      ok: true,
      result: { outcome: 'deleted', agent: 'claude' }
    })

    const api = createWebAiVaultApi()

    const listed = await api.listSessions({
      executionHostScope: LOCAL_EXECUTION_HOST_ID,
      afterFingerprint: 'fp-1'
    })
    expect(listed.sessions).toEqual([
      { id: 's-1', executionHostId: 'runtime:web-local-proxy', hostPairingRevision: 42 }
    ])
    expect(callRuntimeResultMock).toHaveBeenCalledWith(
      'aiVault.listSessions',
      expect.objectContaining({
        afterFingerprint: 'fp-1',
        executionHostId: 'runtime:web-local-proxy'
      })
    )

    const titles = await api.resolveSessionTitles({
      executionHostScope: LOCAL_EXECUTION_HOST_ID,
      requests: [{ agent: 'claude', transcriptPath: '/tmp/s.jsonl', sessionId: 's-1' }]
    })
    expect(titles.titles).toEqual([{ key: 'k-1', title: 'Restored title' }])

    const searchRes = await api.searchSessions({ query: 'hello' }, LOCAL_EXECUTION_HOST_ID)
    expect(searchRes).toMatchObject({ kind: 'results', generation: 1 })

    const status = await api.searchStatus(LOCAL_EXECUTION_HOST_ID)
    expect(status.enabled).toBe(true)
    expect(status.filesIndexed).toBe(12)

    const handoff = await api.prepareSessionHandoff({
      agent: 'claude',
      filePath: '/tmp/s.jsonl',
      sessionId: 's-1',
      executionHostId: LOCAL_EXECUTION_HOST_ID
    })
    expect(handoff).toEqual({ transcriptPath: '/tmp/handoff.md' })

    const deleted = await api.deleteSession({
      agent: 'claude',
      filePath: '/tmp/s.jsonl',
      sessionId: 's-1',
      executionHostId: LOCAL_EXECUTION_HOST_ID,
      expectedEnvironmentPairingRevision: 42
    })
    expect(deleted).toEqual({ outcome: 'deleted' })

    // Other remote hosts remain strictly blocked even when local-proxy is active.
    const otherHost = await api.listSessions({ executionHostScope: 'runtime:web-remote' })
    expect(otherHost.sessions).toEqual([])
    expect(otherHost.issues).toHaveLength(1)
    expect(await api.searchSessions({ query: 'hello' }, 'runtime:web-remote')).toEqual({
      kind: 'unavailable',
      reason: 'no-service'
    })
    expect(
      await api.deleteSession({
        agent: 'claude',
        filePath: '/tmp/s.jsonl',
        sessionId: 's-1',
        executionHostId: 'runtime:web-remote'
      })
    ).toEqual({ outcome: 'rejected', agent: 'claude', reason: 'non-local-host' })
  })

  it('rejects local scope when the active environment is a real remote runtime', async () => {
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    activeEnvironmentRef.current = { id: 'web-remote', createdAt: 1000, pairingRevision: 7 }
    const api = createWebAiVaultApi()

    const listed = await api.listSessions({ executionHostScope: LOCAL_EXECUTION_HOST_ID })
    expect(listed.sessions).toEqual([])
    expect(listed.issues).toHaveLength(1)
    expect(
      await api.resolveSessionTitles({
        executionHostScope: LOCAL_EXECUTION_HOST_ID,
        requests: [{ agent: 'claude', transcriptPath: '/tmp/s.jsonl', sessionId: 's-1' }]
      })
    ).toEqual({ titles: [] })
    expect(await api.searchSessions({ query: 'hello' }, LOCAL_EXECUTION_HOST_ID)).toEqual({
      kind: 'unavailable',
      reason: 'no-service'
    })
    expect((await api.searchStatus(LOCAL_EXECUTION_HOST_ID)).enabled).toBe(false)
    expect(
      await api.prepareSessionHandoff({
        agent: 'claude',
        filePath: '/tmp/s.jsonl',
        sessionId: 's-1',
        executionHostId: LOCAL_EXECUTION_HOST_ID
      })
    ).toEqual({})
    expect(
      await api.deleteSession({
        agent: 'claude',
        filePath: '/tmp/s.jsonl',
        sessionId: 's-1',
        executionHostId: LOCAL_EXECUTION_HOST_ID
      })
    ).toEqual({ outcome: 'rejected', agent: 'claude', reason: 'non-local-host' })
    expect(callRuntimeResultMock).not.toHaveBeenCalled()
    expect(callRuntimeEnvelopeMock).not.toHaveBeenCalled()
  })
})
