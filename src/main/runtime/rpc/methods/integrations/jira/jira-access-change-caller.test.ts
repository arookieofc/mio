import { expect, it, vi } from 'vitest'
import type { MioRuntimeService } from '../../../../mio-runtime'
import type { RpcDispatchStreamingOptions } from '../../../dispatch/dispatcher-stream-options'
import { RpcDispatcher } from '../../../dispatcher'
import { JIRA_METHODS } from './jira'

it('only removes a Jira credential for an eligible caller', async () => {
  const disconnect = vi.fn(async () => ({ ok: true }))
  const runtime = {
    getRuntimeId: () => 'jira-test-host',
    jiraDisconnect: disconnect
  }
  const dispatcher = new RpcDispatcher({
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only the RPC target method and metadata are exercised.
    runtime: runtime as unknown as MioRuntimeService,
    methods: JIRA_METHODS
  })
  const paired: RpcDispatchStreamingOptions = {
    callerScope: { kind: 'runtime-paired', grants: [] },
    caller: { kind: 'paired-device', deviceId: 'desktop-1', agent: true }
  }
  const request = {
    id: 'disconnect',
    authToken: 'test',
    method: 'jira.disconnect',
    params: { siteId: 'site-1' }
  }
  await expect(dispatcher.dispatch(request, paired)).resolves.toMatchObject({
    ok: false,
    error: { code: 'invalid_argument' }
  })
  expect(disconnect).not.toHaveBeenCalled()
  await expect(
    dispatcher.dispatch(request, {
      ...paired,
      caller: { kind: 'paired-device', deviceId: 'desktop-1' }
    })
  ).resolves.toMatchObject({ ok: true })
  expect(disconnect).toHaveBeenCalledExactlyOnceWith('site-1')
})
