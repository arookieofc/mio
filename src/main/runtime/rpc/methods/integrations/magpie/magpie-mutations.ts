import { defineMethod, defineStreamingMethod, type RpcContext } from '../../../core'
import { bindStructuredAgentSessionStream } from '../../structured-sessions/subscriptions/structured-agent-session-status-stream'
import { startMagpieAccountLoginStream } from '../../../../../magpie/magpie-account-login-stream'
import { startMagpieLogStream } from '../../../../../magpie/magpie-log-stream'
import {
  addMagpieGroupAndList,
  addMagpieGroupRuleAndDetail,
  addMagpieProviderAndList,
  deleteMagpieGroupAndList,
  deleteMagpieGroupRuleAndDetail,
  fetchMagpieGroupDetail,
  forgetMagpieAccountAndList,
  getMagpiePresets,
  getMagpieRequests,
  moveMagpieGroupRuleAndDetail,
  removeMagpieProviderAndList,
  restoreMagpieGroupAndList,
  runMagpieProviderTest,
  toggleMagpieProviderAndList,
  updateMagpieGroupAndList,
  updateMagpieProviderKeyAndList
} from '../../../../../magpie/magpie-mutations-service'
import {
  MagpieAccountAddStreamParams,
  MagpieAddGroupParams,
  MagpieAddGroupRuleParams,
  MagpieAddProviderParams,
  MagpieDeleteGroupRuleParams,
  MagpieForgetAccountParams,
  MagpieGroupIdParams,
  MagpieLogsStreamParams,
  MagpieMoveGroupRuleParams,
  MagpiePresetsParams,
  MagpieProviderIdParams,
  MagpieRequestsParams,
  MagpieSetProviderEnabledParams,
  MagpieSetProviderKeyParams,
  MagpieUpdateGroupParams
} from '../../../../../../shared/rpc-contract/magpie/magpie-mutation-params'

function bindMagpieChildStream<TEvent extends { type: string }>(
  ctx: RpcContext,
  prefix: string,
  terminalType: TEvent['type'],
  emit: (result: unknown) => void,
  start: (signal: AbortSignal, onEvent: (event: TEvent) => void) => Promise<() => void>
): Promise<void> {
  const controller = new AbortController()
  let detach = (): void => {}
  const frame = ctx.requestId ? `:${ctx.requestId}` : ''
  const stream = bindStructuredAgentSessionStream(
    ctx,
    `magpie:${prefix}:${ctx.connectionId ?? 'local'}${frame}`,
    () => {
      controller.abort()
      detach()
    }
  )
  if (stream.isClosed()) {
    return Promise.resolve()
  }
  return start(controller.signal, (event) => {
    if (!stream.isClosed()) {
      emit(event)
    }
    if (event.type === terminalType) {
      stream.close()
    }
  })
    .then((stop) => {
      detach = stop
      if (stream.isClosed()) {
        stop()
      }
    })
    .catch((error) => {
      stream.close()
      throw error
    })
}

export const MAGPIE_MUTATION_METHODS = [
  defineMethod({
    name: 'magpie.presets',
    permission: 'workspace',
    params: MagpiePresetsParams,
    handler: () => getMagpiePresets()
  }),
  defineMethod({
    name: 'magpie.addProvider',
    permission: 'host-admin',
    params: MagpieAddProviderParams,
    handler: (params) => addMagpieProviderAndList(params)
  }),
  defineMethod({
    name: 'magpie.setProviderEnabled',
    permission: 'host-admin',
    params: MagpieSetProviderEnabledParams,
    handler: (params) => toggleMagpieProviderAndList(params)
  }),
  defineMethod({
    name: 'magpie.setProviderKey',
    permission: 'host-admin',
    params: MagpieSetProviderKeyParams,
    handler: (params) => updateMagpieProviderKeyAndList(params)
  }),
  defineMethod({
    name: 'magpie.testProvider',
    permission: 'host-admin',
    params: MagpieProviderIdParams,
    handler: (params) => runMagpieProviderTest(params.id)
  }),
  defineMethod({
    name: 'magpie.deleteProvider',
    permission: 'host-admin',
    params: MagpieProviderIdParams,
    handler: (params) => removeMagpieProviderAndList(params.id)
  }),
  defineMethod({
    name: 'magpie.groupDetail',
    permission: 'workspace',
    params: MagpieGroupIdParams,
    handler: (params) => fetchMagpieGroupDetail(params.id)
  }),
  defineMethod({
    name: 'magpie.addGroup',
    permission: 'host-admin',
    params: MagpieAddGroupParams,
    handler: (params) => addMagpieGroupAndList(params)
  }),
  defineMethod({
    name: 'magpie.updateGroup',
    permission: 'host-admin',
    params: MagpieUpdateGroupParams,
    handler: (params) => updateMagpieGroupAndList(params)
  }),
  defineMethod({
    name: 'magpie.deleteGroup',
    permission: 'host-admin',
    params: MagpieGroupIdParams,
    handler: (params) => deleteMagpieGroupAndList(params.id)
  }),
  defineMethod({
    name: 'magpie.restoreGroup',
    permission: 'host-admin',
    params: MagpieGroupIdParams,
    handler: (params) => restoreMagpieGroupAndList(params.id)
  }),
  defineMethod({
    name: 'magpie.addGroupRule',
    permission: 'host-admin',
    params: MagpieAddGroupRuleParams,
    handler: (params) => addMagpieGroupRuleAndDetail(params)
  }),
  defineMethod({
    name: 'magpie.deleteGroupRule',
    permission: 'host-admin',
    params: MagpieDeleteGroupRuleParams,
    handler: (params) => deleteMagpieGroupRuleAndDetail(params)
  }),
  defineMethod({
    name: 'magpie.moveGroupRule',
    permission: 'host-admin',
    params: MagpieMoveGroupRuleParams,
    handler: (params) => moveMagpieGroupRuleAndDetail(params)
  }),
  defineMethod({
    name: 'magpie.forgetAccount',
    permission: 'host-admin',
    params: MagpieForgetAccountParams,
    handler: (params) => forgetMagpieAccountAndList(params)
  }),
  defineStreamingMethod({
    name: 'magpie.accountAddStream',
    permission: 'host-admin',
    params: MagpieAccountAddStreamParams,
    handler: (params, ctx, emit) =>
      bindMagpieChildStream(ctx, 'account-add', 'done', emit, (signal, onEvent) =>
        startMagpieAccountLoginStream(
          { agent: params.agent, host: params.host, signal, emit: onEvent },
          {}
        )
      )
  }),
  defineMethod({
    name: 'magpie.requests',
    permission: 'workspace',
    params: MagpieRequestsParams,
    handler: (params) => getMagpieRequests(params)
  }),
  defineStreamingMethod({
    name: 'magpie.logsStream',
    permission: 'workspace',
    params: MagpieLogsStreamParams,
    handler: (params, ctx, emit) =>
      bindMagpieChildStream(ctx, 'logs', 'end', emit, (signal, onEvent) =>
        startMagpieLogStream({ lines: params.lines, signal, emit: onEvent }, {})
      )
  })
] as const
