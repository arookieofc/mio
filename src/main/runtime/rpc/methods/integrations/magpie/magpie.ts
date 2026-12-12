import { defineMethod } from '../../../core'
import {
  applyMagpieAccountSwitch,
  applyMagpieProfile,
  applyMagpieAgentModel,
  createMagpieProfile,
  getMagpieAccounts,
  getMagpieAgents,
  getMagpieGroups,
  getMagpieLogs,
  getMagpieModels,
  getMagpieProfiles,
  getMagpieProviders,
  getMagpieQuotas,
  getMagpieSessions,
  getMagpieStatus,
  getMagpieUsage,
  refreshMagpieAccountSignIns,
  refreshMagpieCatalog,
  removeMagpieAgentConnection,
  removeMagpieProfile,
  startMagpieGateway,
  startMagpieWeb,
  stopMagpieGateway,
  stopMagpieWeb
} from '../../../../../magpie/magpie-service'
import {
  MagpieAccountsParams,
  MagpieAgentsParams,
  MagpieDeleteProfileParams,
  MagpieDisconnectAgentParams,
  MagpieGroupsParams,
  MagpieLogsParams,
  MagpieModelsParams,
  MagpieProvidersParams,
  MagpieRefreshAccountsParams,
  MagpieSessionsParams,
  MagpieSwitchAccountParams,
  MagpieProfilesParams,
  MagpieQuotasParams,
  MagpieSaveProfileParams,
  MagpieSetAgentModelParams,
  MagpieStartGatewayParams,
  MagpieStartWebParams,
  MagpieStatusParams,
  MagpieStopGatewayParams,
  MagpieStopWebParams,
  MagpieSyncParams,
  MagpieUseProfileParams,
  MagpieUsageParams
} from '../../../../../../shared/rpc-contract/magpie/magpie-params'
import { MAGPIE_MUTATION_METHODS } from './magpie-mutations'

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
  }),
  defineMethod({
    name: 'magpie.profiles',
    permission: 'workspace',
    params: MagpieProfilesParams,
    handler: () => getMagpieProfiles()
  }),
  defineMethod({
    name: 'magpie.saveProfile',
    permission: 'host-admin',
    params: MagpieSaveProfileParams,
    handler: (params) => createMagpieProfile(params.name)
  }),
  defineMethod({
    name: 'magpie.useProfile',
    permission: 'host-admin',
    params: MagpieUseProfileParams,
    handler: (params) => applyMagpieProfile(params.name)
  }),
  defineMethod({
    name: 'magpie.deleteProfile',
    permission: 'host-admin',
    params: MagpieDeleteProfileParams,
    handler: (params) => removeMagpieProfile(params.name)
  }),
  defineMethod({
    name: 'magpie.groups',
    permission: 'workspace',
    params: MagpieGroupsParams,
    handler: () => getMagpieGroups()
  }),
  defineMethod({
    name: 'magpie.sync',
    permission: 'host-admin',
    params: MagpieSyncParams,
    handler: () => refreshMagpieCatalog()
  }),
  defineMethod({
    name: 'magpie.accounts',
    permission: 'workspace',
    params: MagpieAccountsParams,
    handler: (params) => getMagpieAccounts(params.agent)
  }),
  defineMethod({
    name: 'magpie.switchAccount',
    permission: 'host-admin',
    params: MagpieSwitchAccountParams,
    handler: (params) => applyMagpieAccountSwitch(params)
  }),
  defineMethod({
    name: 'magpie.refreshAccounts',
    permission: 'host-admin',
    params: MagpieRefreshAccountsParams,
    handler: () => refreshMagpieAccountSignIns()
  }),
  defineMethod({
    name: 'magpie.providers',
    permission: 'workspace',
    params: MagpieProvidersParams,
    handler: () => getMagpieProviders()
  }),
  defineMethod({
    name: 'magpie.sessions',
    permission: 'workspace',
    params: MagpieSessionsParams,
    handler: (params) => getMagpieSessions(params.days)
  }),
  defineMethod({
    name: 'magpie.logs',
    permission: 'workspace',
    params: MagpieLogsParams,
    handler: (params) => getMagpieLogs(params.lines)
  }),
  ...MAGPIE_MUTATION_METHODS
] as const
