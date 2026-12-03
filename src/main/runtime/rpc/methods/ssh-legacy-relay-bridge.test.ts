import '../dispatch/testing/unused-default-rpc-methods.test-fixture'
import { describe, expect, it } from 'vitest'
import { SSH_METHODS } from './ssh/ssh'
import type { OrcaRuntimeService } from '../../orca-runtime'
import { RpcDispatcher } from '../dispatcher'

function dispatcher(): RpcDispatcher {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: rejected requests only need the runtime id for the error envelope.
  const runtime = { getRuntimeId: () => 'test-runtime' } as unknown as OrcaRuntimeService
  return new RpcDispatcher({ runtime, methods: SSH_METHODS })
}

describe('ssh legacy relay bridge RPC methods', () => {
  it('rejects an empty pty id', async () => {
    const response = await dispatcher().dispatch({
      id: 'req-1',
      authToken: 'tok',
      method: 'ssh.attachLegacyRelayBridgedPane',
      params: { ptyId: '' }
    })
    expect(response).toMatchObject({ ok: false, error: { code: 'invalid_argument' } })
  })

  it('refuses a mobile caller writing to a bridged shell', async () => {
    const response = await dispatcher().dispatch(
      {
        id: 'req-2',
        authToken: 'tok',
        method: 'ssh.writeLegacyRelayBridgedPane',
        params: { ptyId: 'ssh:t@@r1', data: 'ls\n' }
      },
      { clientKind: 'mobile', pairedDeviceId: 'phone', callerScope: { kind: 'mobile' } }
    )
    expect(response).toMatchObject({ ok: false, error: { code: 'forbidden' } })
  })
})
