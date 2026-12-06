import { defineMethod } from '../../../core'
import {
  getMagpieModels,
  getMagpieQuotas,
  getMagpieStatus,
  getMagpieUsage,
  startMagpieWeb,
  stopMagpieWeb
} from '../../../../../magpie/magpie-service'
import {
  MagpieModelsParams,
  MagpieQuotasParams,
  MagpieStartWebParams,
  MagpieStatusParams,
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
  })
] as const
