import type {
  MagpieAccountsResponse,
  MagpieLogsResponse,
  MagpieProvidersResponse,
  MagpieSessionsResponse
} from '../../shared/magpie/magpie-types'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import {
  getOptionalNumberFlag,
  getOptionalStringFlag,
  getRequiredStringFlag
} from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  formatMagpieAccountRefresh,
  formatMagpieAccountSwitch,
  formatMagpieAccounts,
  formatMagpieLogs,
  formatMagpieProviders,
  formatMagpieSessions
} from './magpie-format-insights'

function boundedIntegerFlag(
  flags: HandlerContext['flags'],
  name: string,
  min: number,
  max: number
): number | undefined {
  const value = getOptionalNumberFlag(flags, name)
  if (value === undefined) {
    return undefined
  }
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--${name} must be an integer between ${min} and ${max}`
    )
  }
  return value
}

async function magpieAccounts({ flags, client, json }: HandlerContext): Promise<void> {
  const agent = getOptionalStringFlag(flags, 'agent')
  const response = await client.call<MagpieAccountsResponse>('magpie.accounts', {
    ...(agent !== undefined && { agent })
  })
  printResult(response, json, formatMagpieAccounts)
}

async function magpieAccountSwitch({ flags, client, json }: HandlerContext): Promise<void> {
  const agent = getRequiredStringFlag(flags, 'agent')
  const target = getRequiredStringFlag(flags, 'target')
  const response = await client.call<MagpieAccountsResponse>('magpie.switchAccount', {
    agent,
    target
  })
  printResult(response, json, (value) => formatMagpieAccountSwitch(value, agent, target))
}

async function magpieAccountRefresh({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieAccountsResponse>('magpie.refreshAccounts')
  printResult(response, json, formatMagpieAccountRefresh)
}

async function magpieProviders({ client, json }: HandlerContext): Promise<void> {
  const response = await client.call<MagpieProvidersResponse>('magpie.providers')
  printResult(response, json, formatMagpieProviders)
}

async function magpieSessions({ flags, client, json }: HandlerContext): Promise<void> {
  const days = boundedIntegerFlag(flags, 'days', 1, 90)
  const response = await client.call<MagpieSessionsResponse>('magpie.sessions', {
    ...(days !== undefined && { days })
  })
  printResult(response, json, formatMagpieSessions)
}

async function magpieLogs({ flags, client, json }: HandlerContext): Promise<void> {
  const lines = boundedIntegerFlag(flags, 'lines', 1, 200)
  const response = await client.call<MagpieLogsResponse>('magpie.logs', {
    ...(lines !== undefined && { lines })
  })
  printResult(response, json, formatMagpieLogs)
}

export const MAGPIE_INSIGHTS_HANDLERS: Record<string, CommandHandler> = {
  'magpie accounts': magpieAccounts,
  'magpie account switch': magpieAccountSwitch,
  'magpie account refresh': magpieAccountRefresh,
  'magpie providers': magpieProviders,
  'magpie sessions': magpieSessions,
  'magpie logs': magpieLogs
}
