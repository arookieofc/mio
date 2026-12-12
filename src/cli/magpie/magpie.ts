import type {
  MagpieAgentsResponse,
  MagpieGatewayControlPlaneInfo,
  MagpieGroupsResponse,
  MagpieModelsResponse,
  MagpieProfilesResponse,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieSyncResponse,
  MagpieUsagePeriod,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../shared/magpie/magpie-types'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  formatMagpieAgentDisconnect,
  formatMagpieAgentSet,
  formatMagpieAgents,
  formatMagpieGateway,
  formatMagpieModels,
  formatMagpieQuotas,
  formatMagpieStatus,
  formatMagpieUsage,
  formatMagpieWeb
} from './magpie-format'
import type { MagpieProfileUseResponse } from './magpie-format-extra'
import {
  formatMagpieGroups,
  formatMagpieProfileDeleted,
  formatMagpieProfileSaved,
  formatMagpieProfiles,
  formatMagpieProfileUsed,
  formatMagpieSync
} from './magpie-format-extra'
import { MAGPIE_INSIGHTS_HANDLERS } from './magpie-insights-handlers'
import { MAGPIE_MUTATION_HANDLERS } from './magpie-mutations-handlers'

const USAGE_PERIODS = [
  'today',
  'week',
  'month',
  'all'
] as const satisfies readonly MagpieUsagePeriod[]

// Mirrors the effort values Magpie's CLI accepts (src/main/magpie/magpie-agents.ts).
const EFFORT_LEVELS = [
  'default',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
  'ultra'
] as const

function isUsagePeriod(value: string): value is MagpieUsagePeriod {
  return USAGE_PERIODS.some((period) => period === value)
}

function effortFlag(flags: HandlerContext['flags']): string | undefined {
  const value = getOptionalStringFlag(flags, 'effort')
  if (value === undefined) {
    return undefined
  }
  const normalized = value.trim().toLowerCase()
  if (!EFFORT_LEVELS.some((level) => level === normalized)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--effort must be one of: ${EFFORT_LEVELS.join(', ')}`
    )
  }
  return normalized
}

function usagePeriod(ctx: HandlerContext): MagpieUsagePeriod {
  const value = getOptionalStringFlag(ctx.flags, 'period')
  if (value === undefined) {
    return 'today'
  }
  if (isUsagePeriod(value)) {
    return value
  }
  throw new RuntimeClientError(
    'invalid_argument',
    `--period must be one of: ${USAGE_PERIODS.join(', ')}`
  )
}

function matchesSearch(value: string | null, needle: string): boolean {
  return value !== null && value.toLowerCase().includes(needle)
}

async function magpieStatus({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieStatusSnapshot>('magpie.status')
  printResult(response, json, formatMagpieStatus)
}

async function magpieModels({ flags, client, json }: HandlerContext): Promise<void> {
  const search = getOptionalStringFlag(flags, 'search')
  const needle = search?.toLowerCase()
  const response = await client.call<MagpieModelsResponse>('magpie.models')
  const result = needle
    ? {
        ...response.result,
        models: response.result.models.filter(
          (model) =>
            matchesSearch(model.id, needle) ||
            matchesSearch(model.displayName, needle) ||
            matchesSearch(model.ownedBy, needle) ||
            matchesSearch(model.magpieLabel, needle)
        )
      }
    : response.result
  printResult({ ...response, result }, json, (value) => formatMagpieModels(value, search))
}

async function magpieQuotas({ flags, client, json }: HandlerContext): Promise<void> {
  const provider = getOptionalStringFlag(flags, 'provider')?.toLowerCase()
  const response = await client.call<MagpieQuotasResponse>('magpie.quotas')
  const result = provider
    ? {
        quotas: response.result.quotas.filter((entry) => entry.provider.toLowerCase() === provider)
      }
    : response.result
  printResult({ ...response, result }, json, (value) =>
    formatMagpieQuotas(value, getOptionalStringFlag(flags, 'provider'))
  )
}

async function magpieUsage(ctx: HandlerContext): Promise<void> {
  const period = usagePeriod(ctx)
  const response = await ctx.client.call<MagpieUsageSummary>('magpie.usage', { period })
  printResult(response, ctx.json, formatMagpieUsage)
}

function webHandler(method: 'magpie.startWeb' | 'magpie.stopWeb'): CommandHandler {
  return async ({ client, json }: HandlerContext) => {
    const response = await client.call<MagpieWebControlPlaneInfo>(method)
    printResult(response, json, formatMagpieWeb)
  }
}

function gatewayHandler(method: 'magpie.startGateway' | 'magpie.stopGateway'): CommandHandler {
  return async ({ client, json }: HandlerContext) => {
    const response = await client.call<MagpieGatewayControlPlaneInfo>(method)
    printResult(response, json, formatMagpieGateway)
  }
}

async function magpieAgents({ flags, client, json }: HandlerContext): Promise<void> {
  const connectedOnly = flags.get('connected') === true
  const response = await client.call<MagpieAgentsResponse>('magpie.agents')
  const result = connectedOnly
    ? { agents: response.result.agents.filter((agent) => agent.connected) }
    : response.result
  printResult({ ...response, result }, json, (value) => formatMagpieAgents(value, connectedOnly))
}

async function magpieAgentSet({ flags, client, json }: HandlerContext): Promise<void> {
  const agent = getRequiredStringFlag(flags, 'agent')
  const model = getRequiredStringFlag(flags, 'model')
  const effort = effortFlag(flags)
  const response = await client.call<MagpieAgentsResponse>('magpie.setAgentModel', {
    agent,
    model,
    ...(effort ? { effort } : {})
  })
  printResult(response, json, (value) => formatMagpieAgentSet(value, agent, model, effort))
}

async function magpieAgentDisconnect({ flags, client, json }: HandlerContext): Promise<void> {
  const agent = getRequiredStringFlag(flags, 'agent')
  const response = await client.call<MagpieAgentsResponse>('magpie.disconnectAgent', { agent })
  printResult(response, json, (value) => formatMagpieAgentDisconnect(value, agent))
}

async function magpieProfiles({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieProfilesResponse>('magpie.profiles')
  printResult(response, json, formatMagpieProfiles)
}

async function magpieProfileSave({ flags, client, json }: HandlerContext): Promise<void> {
  const name = getRequiredStringFlag(flags, 'name')
  const response = await client.call<MagpieProfilesResponse>('magpie.saveProfile', { name })
  printResult(response, json, (value) => formatMagpieProfileSaved(value, name))
}

async function magpieProfileUse({ flags, client, json }: HandlerContext): Promise<void> {
  const name = getRequiredStringFlag(flags, 'name')
  const response = await client.call<MagpieProfileUseResponse>('magpie.useProfile', { name })
  printResult(response, json, (value) => formatMagpieProfileUsed(value, name))
}

async function magpieProfileRemove({ flags, client, json }: HandlerContext): Promise<void> {
  const name = getRequiredStringFlag(flags, 'name')
  const response = await client.call<MagpieProfilesResponse>('magpie.deleteProfile', { name })
  printResult(response, json, (value) => formatMagpieProfileDeleted(value, name))
}

async function magpieGroups({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieGroupsResponse>('magpie.groups')
  printResult(response, json, formatMagpieGroups)
}

async function magpieSync({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieSyncResponse>('magpie.sync')
  printResult(response, json, formatMagpieSync)
}

export const MAGPIE_HANDLERS: Record<string, CommandHandler> = {
  'magpie status': magpieStatus,
  'magpie models': magpieModels,
  'magpie quotas': magpieQuotas,
  'magpie usage': magpieUsage,
  'magpie web start': webHandler('magpie.startWeb'),
  'magpie web stop': webHandler('magpie.stopWeb'),
  'magpie gateway start': gatewayHandler('magpie.startGateway'),
  'magpie gateway stop': gatewayHandler('magpie.stopGateway'),
  'magpie agents': magpieAgents,
  'magpie agent set': magpieAgentSet,
  'magpie agent disconnect': magpieAgentDisconnect,
  'magpie profiles': magpieProfiles,
  'magpie profile save': magpieProfileSave,
  'magpie profile use': magpieProfileUse,
  'magpie profile rm': magpieProfileRemove,
  'magpie groups': magpieGroups,
  'magpie sync': magpieSync,
  ...MAGPIE_INSIGHTS_HANDLERS,
  ...MAGPIE_MUTATION_HANDLERS
}
