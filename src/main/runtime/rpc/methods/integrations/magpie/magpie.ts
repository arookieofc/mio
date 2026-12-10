import { defineMethod } from '../../../core'
import {
  applyMagpieAgentModel,
  getMagpieAgents,
  getMagpieModels,
  getMagpieQuotas,
  getMagpieStatus,
  getMagpieUsage,
  removeMagpieAgentConnection,
  startMagpieGateway,
  startMagpieWeb,
  stopMagpieGateway,
  stopMagpieWeb
} from '../../../../../magpie/magpie-service'
import {
  MagpieAgentsParams,
  MagpieDisconnectAgentParams,
  MagpieModelsParams,
  MagpieQuotasParams,
  MagpieSetAgentModelParams,
  MagpieStartGatewayParams,
  MagpieStartWebParams,
  MagpieStatusParams,
  MagpieStopGatewayParams,
  MagpieStopWebParams,
  MagpieUsageParams
} from '../../../../../../shared/rpc-contract/magpie/magpie-params'

export const MAGPIE_METHODS = [
  defineMethod({
    name: 'magpie.status',
    permission: 'workspace',
    params: MagpieStatusParams,
    handler: (_params, { signal }) => getMagpieStatus(signal)
  }),
  defineMethod({
    name: 'magpie.models',
    permission: 'workspace',
    params: MagpieModelsParams,
    handler: (_params, { signal }) => getMagpieModels(signal)
  }),
  defineMethod({
    name: 'magpie.quotas',
    permission: 'workspace',
    params: MagpieQuotasParams,
    handler: (_params, { signal }) => getMagpieQuotas(signal)
  }),
  defineMethod({
    name: 'magpie.usage',
    permission: 'workspace',
    params: MagpieUsageParams,
    handler: (params, { signal }) => getMagpieUsage(params.period, signal)
  }),
  defineMethod({
    name: 'magpie.startWeb',
    permission: 'host-admin',
    params: MagpieStartWebParams,
    handler: () => startMagpieWeb()
  }),
  defineMethod({
    name: 'magpie.stopWeb',
    permission: 'host-admin',
    params: MagpieStopWebParams,
    handler: () => stopMagpieWeb()
  }),
  defineMethod({
    name: 'magpie.startGateway',
    permission: 'host-admin',
    params: MagpieStartGatewayParams,
    handler: () => startMagpieGateway()
  }),
  defineMethod({
    name: 'magpie.stopGateway',
    permission: 'host-admin',
    params: MagpieStopGatewayParams,
    handler: () => stopMagpieGateway()
  }),
  defineMethod({
    name: 'magpie.agents',
    permission: 'workspace',
    params: MagpieAgentsParams,
    handler: () => getMagpieAgents()
  }),
  defineMethod({
    name: 'magpie.setAgentModel',
    permission: 'host-admin',
    params: MagpieSetAgentModelParams,
    handler: (params) => applyMagpieAgentModel(params)
  }),
  defineMethod({
    name: 'magpie.disconnectAgent',
    permission: 'host-admin',
    params: MagpieDisconnectAgentParams,
    handler: (params) => removeMagpieAgentConnection(params.agent)
  })
] as const
