import { mkdtempSync } from 'node:fs'
import type * as nodeOs from 'node:os'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { removeTreeSync } from '../../../../../shared/file-write/windows-transient-lock-removal'
import { MioRuntimeService } from '../../../mio-runtime'
import { OWNER_RPC_CALLER_SCOPE } from '../../callers/rpc-caller-scope'
import { RpcDispatcher } from '../../dispatcher'

const homeState = vi.hoisted(() => ({ dir: '' }))

vi.mock('node:os', async (importOriginal) => {
  const actual = await importOriginal<typeof nodeOs>()
  return {
    ...actual,
    homedir: () => homeState.dir || actual.homedir()
  }
})

const { ACCOUNT_METHODS } = await import('./accounts')
const { USAGE_CREDENTIAL_METHODS } = await import('./usage-credentials')

describe('usage-credentials and interactive login RPCs', () => {
  let tempHome = ''

  beforeEach(() => {
    tempHome = mkdtempSync(join(tmpdir(), 'mio-account-rpc-'))
    homeState.dir = tempHome
  })

  afterEach(() => {
    homeState.dir = ''
    if (tempHome) {
      removeTreeSync(tempHome)
      tempHome = ''
    }
  })

  it('persists and clears OpenCode Go API key via accounts.opencodeGo* RPCs', async () => {
    const runtime = new MioRuntimeService()
    let invalidatedCleared: boolean | undefined
    const fakeRateLimits = {
      refresh: async () => {},
      invalidateOpenCodeGoCredentialState: (opts?: { apiKeyCleared?: boolean }) => {
        invalidatedCleared = opts?.apiKeyCleared ?? false
      },
      invalidateMiniMaxCredentialState: () => {},
      invalidateZcodeCredentialState: () => {}
    }
    vi.spyOn(runtime, 'requireUsageRateLimits').mockReturnValue(
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only implements the RateLimitService methods exercised by OpenCode Go refresh.
      fakeRateLimits as unknown as ReturnType<MioRuntimeService['requireUsageRateLimits']>
    )

    const dispatcher = new RpcDispatcher({
      runtime,
      methods: USAGE_CREDENTIAL_METHODS,
      callerScope: OWNER_RPC_CALLER_SCOPE
    })

    const initialStatus = await dispatcher.dispatch({
      id: 'req-1',
      authToken: 'tok',
      method: 'accounts.opencodeGoCredentialsStatus',
      params: null
    })
    expect(initialStatus).toMatchObject({ ok: true, result: { apiKeyConfigured: false } })

    const saved = await dispatcher.dispatch({
      id: 'req-2',
      authToken: 'tok',
      method: 'accounts.opencodeGoSaveApiKey',
      params: { apiKey: 'test-opencode-go-secret' }
    })
    expect(saved).toMatchObject({ ok: true, result: { apiKeyConfigured: true } })
    expect(invalidatedCleared).toBe(false)

    const cleared = await dispatcher.dispatch({
      id: 'req-3',
      authToken: 'tok',
      method: 'accounts.opencodeGoClearApiKey',
      params: null
    })
    expect(cleared).toMatchObject({ ok: true, result: { apiKeyConfigured: false } })
    expect(invalidatedCleared).toBe(true)
  })

  it('allows interactive Claude/Codex login RPCs for runtime desktop clients and rejects mobile clients', async () => {
    const runtime = new MioRuntimeService()
    const addClaudeSpy = vi.spyOn(runtime, 'addClaudeAccount').mockResolvedValue({
      accounts: [],
      activeAccountId: null
    })
    const addCodexSpy = vi.spyOn(runtime, 'addCodexAccount').mockResolvedValue({
      accounts: [],
      activeAccountId: null
    })

    const methods = ACCOUNT_METHODS.map(({ requires: _requires, ...method }) => method)
    const runtimeDispatcher = new RpcDispatcher({
      runtime,
      methods,
      callerScope: { kind: 'runtime-paired', grants: [] }
    })
    const ownerDispatcher = new RpcDispatcher({
      runtime,
      methods,
      callerScope: OWNER_RPC_CALLER_SCOPE
    })

    const mobileClaude = await ownerDispatcher.dispatch(
      {
        id: 'req-m1',
        authToken: 'tok',
        method: 'accounts.addClaude',
        params: {}
      },
      { clientKind: 'mobile' }
    )
    expect(mobileClaude).toMatchObject({
      ok: false,
      error: { message: 'Account sign-in is only available on the Mio desktop host.' }
    })

    const mobileCodex = await ownerDispatcher.dispatch(
      {
        id: 'req-m2',
        authToken: 'tok',
        method: 'accounts.addCodex',
        params: {}
      },
      { clientKind: 'mobile' }
    )
    expect(mobileCodex).toMatchObject({
      ok: false,
      error: { message: 'Account sign-in is only available on the Mio desktop host.' }
    })

    const desktopClaude = await runtimeDispatcher.dispatch(
      {
        id: 'req-d1',
        authToken: 'tok',
        method: 'accounts.addClaude',
        params: { copyLink: true }
      },
      { clientKind: 'runtime' }
    )
    expect(desktopClaude).toMatchObject({ ok: true })
    expect(addClaudeSpy).toHaveBeenCalledWith(undefined, true)

    const desktopCodex = await runtimeDispatcher.dispatch(
      {
        id: 'req-d2',
        authToken: 'tok',
        method: 'accounts.addCodex',
        params: { runtime: 'host' }
      },
      { clientKind: 'runtime' }
    )
    expect(desktopCodex).toMatchObject({ ok: true })
    expect(addCodexSpy).toHaveBeenCalledWith({ runtime: 'host', wslDistro: null })
  })
})
