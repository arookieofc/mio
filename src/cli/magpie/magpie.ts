import type {
  MagpieModelsResponse,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsagePeriod,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../shared/magpie/magpie-types'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { getOptionalStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  formatMagpieModels,
  formatMagpieQuotas,
  formatMagpieStatus,
  formatMagpieUsage,
  formatMagpieWeb
} from './magpie-format'

const USAGE_PERIODS = [
  'today',
  'week',
  'month',
  'all'
] as const satisfies readonly MagpieUsagePeriod[]

function isUsagePeriod(value: string): value is MagpieUsagePeriod {
  return USAGE_PERIODS.some((period) => period === value)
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

export const MAGPIE_HANDLERS: Record<string, CommandHandler> = {
  'magpie status': magpieStatus,
  'magpie models': magpieModels,
  'magpie quotas': magpieQuotas,
  'magpie usage': magpieUsage,
  'magpie web start': webHandler('magpie.startWeb'),
  'magpie web stop': webHandler('magpie.stopWeb')
}
