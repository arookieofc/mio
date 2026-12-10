import { expect, it, vi } from 'vitest'
import type { MioRuntimeService } from '../../../../mio-runtime'
import type { RpcDispatchStreamingOptions } from '../../../dispatch/dispatcher-stream-options'
import { RpcDispatcher } from '../../../dispatcher'
import { LINEAR_METHODS } from './linear'

it('does not verify a Linear key on behalf of an agent on a paired device', async () => {
  const verify = vi.fn(async () => ({ ok: true }))
  const runtime = {
    getRuntimeId: () => 'linear-test-host',
    linearTestConnection: verify
  }
  const dispatcher = new RpcDispatcher({
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the RPC target method and metadata are exercised.
    runtime: runtime as unknown as MioRuntimeService,
    methods: LINEAR_METHODS
  })
  const paired: RpcDispatchStreamingOptions = {
    callerScope: { kind: 'runtime-paired', grants: [] },
    caller: { kind: 'paired-device', deviceId: 'desktop-1', agent: true }
  }
  const request = {
    id: 'verify',
    authToken: 'test',
    method: 'linear.testConnection',
    params: { workspaceId: 'workspace-1' }
  }
  await expect(dispatcher.dispatch(request, paired)).resolves.toMatchObject({
    ok: false,
    error: { code: 'invalid_argument' }
  })
  expect(verify).not.toHaveBeenCalled()
  await expect(
    dispatcher.dispatch(request, {
      ...paired,
      caller: { kind: 'paired-device', deviceId: 'desktop-1' }
    })
  ).resolves.toMatchObject({ ok: true })
  expect(verify).toHaveBeenCalledExactlyOnceWith('workspace-1')
})
