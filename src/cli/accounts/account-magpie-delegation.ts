import type { MagpieAccountsResponse, MagpieStatusSnapshot } from '../../shared/magpie/magpie-types'
import { getOptionalStringFlag, getRequiredStringFlag } from '../arguments/flags'
import type { CommandHandler, HandlerContext } from '../dispatch/dispatch'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { formatMagpieAccounts } from '../magpie/magpie-format-insights'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import {
  type InteractiveLoginSession,
  withInteractiveLoginCleanup
} from './interactive-login-interruption'

const MAGPIE_LOGIN_AGENT_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/
const COPILOT_HOST_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,127}$/

export type MagpieInteractiveTerminalRunner = (
  command: string,
  args: string[],
  extraEnv: Record<string, string>,
  json: boolean,
  session: InteractiveLoginSession
) => Promise<void>

export async function probeMagpieBinaryForAccountCli(ctx: HandlerContext): Promise<string | null> {
  try {
    const response = await ctx.client.call<MagpieStatusSnapshot>('magpie.status')
    if (response.result.binary?.found) {
      return response.result.binary.path ?? 'magpie'
    }
    return null
  } catch {
    return null
  }
}

function validateMagpieAgentName(agent: string): string {
  const normalized = agent.trim().toLowerCase()
  if (!MAGPIE_LOGIN_AGENT_PATTERN.test(normalized) || normalized.startsWith('-')) {
    throw new RuntimeClientError('invalid_argument', `Unsupported --agent "${agent}".`)
  }
  return normalized
}

function validateMagpieHostFlag(host: string, agent: string): string {
  const value = host.trim()
  if (!COPILOT_HOST_PATTERN.test(value) || value.startsWith('-')) {
    throw new RuntimeClientError('invalid_argument', `Invalid --host "${host}".`)
  }
  if (agent !== 'copilot') {
    throw new RuntimeClientError(
      'invalid_argument',
      '--host is only supported for --agent copilot.'
    )
  }
  return value
}

export async function tryHandleMagpieAccountList(ctx: HandlerContext): Promise<boolean> {
  const binaryPath = await probeMagpieBinaryForAccountCli(ctx)
  if (!binaryPath) {
    return false
  }
  const agentRaw = getOptionalStringFlag(ctx.flags, 'agent')
  const agent = agentRaw ? validateMagpieAgentName(agentRaw) : undefined
  const response = await ctx.client.call<MagpieAccountsResponse>(
    'magpie.accounts',
    agent ? { agent } : {}
  )
  printResult(
    { ...response, result: { ...response.result, source: 'magpie' as const } },
    ctx.json,
    () => formatMagpieAccounts(response.result)
  )
  return true
}

export async function tryHandleMagpieAccountSelect(ctx: HandlerContext): Promise<boolean> {
  const binaryPath = await probeMagpieBinaryForAccountCli(ctx)
  if (!binaryPath) {
    return false
  }
  const agent = validateMagpieAgentName(getRequiredStringFlag(ctx.flags, 'agent'))
  const target = getRequiredStringFlag(ctx.flags, 'account')
  const response = await ctx.client.call<MagpieAccountsResponse>('magpie.switchAccount', {
    agent,
    target
  })
  printResult(
    { ...response, result: { ...response.result, source: 'magpie' as const } },
    ctx.json,
    () => formatMagpieAccounts(response.result)
  )
  return true
}

export async function tryHandleMagpieAccountRemove(ctx: HandlerContext): Promise<boolean> {
  const binaryPath = await probeMagpieBinaryForAccountCli(ctx)
  if (!binaryPath) {
    return false
  }
  const agent = validateMagpieAgentName(getRequiredStringFlag(ctx.flags, 'agent'))
  const target = getRequiredStringFlag(ctx.flags, 'account')
  const response = await ctx.client.call<MagpieAccountsResponse>('magpie.forgetAccount', {
    agent,
    target
  })
  printResult(
    { ...response, result: { ...response.result, source: 'magpie' as const } },
    ctx.json,
    () => formatMagpieAccounts(response.result)
  )
  return true
}

export async function tryHandleMagpieAccountAdd(
  ctx: HandlerContext,
  runInTerminal: MagpieInteractiveTerminalRunner
): Promise<boolean> {
  const binaryPath = await probeMagpieBinaryForAccountCli(ctx)
  if (!binaryPath) {
    return false
  }
  if (
    ctx.flags.has('label') ||
    ctx.flags.has('integration') ||
    ctx.flags.has('method') ||
    ctx.flags.has('answer')
  ) {
    throw new RuntimeClientError(
      'invalid_argument',
      '--label, --integration, --method, and --answer are not supported when Magpie manages accounts.'
    )
  }
  const agentRaw = getOptionalStringFlag(ctx.flags, 'agent') ?? 'claude'
  const agent = validateMagpieAgentName(agentRaw)
  const hostRaw = getOptionalStringFlag(ctx.flags, 'host')
  const host = hostRaw ? validateMagpieHostFlag(hostRaw, agent) : undefined

  const cliArgs = ['accounts', 'add', agent, ...(host ? ['--host', host] : [])]
  const session: InteractiveLoginSession = {
    child: null,
    registering: false,
    terminationPromise: null
  }
  const response = await withInteractiveLoginCleanup(
    session,
    async () => {},
    async () => {
      await runInTerminal(binaryPath, cliArgs, {}, ctx.json, session)
      session.registering = true
      return ctx.client.call<MagpieAccountsResponse>('magpie.accounts', {})
    }
  )
  printResult(
    { ...response, result: { ...response.result, source: 'magpie' as const } },
    ctx.json,
    () => formatMagpieAccounts(response.result)
  )
  return true
}

export function withMagpieAccountDelegation(
  legacyHandlers: Record<string, CommandHandler>,
  runInTerminal: MagpieInteractiveTerminalRunner
): Record<string, CommandHandler> {
  const wrap = (
    name: string,
    tryMagpie: (ctx: HandlerContext) => Promise<boolean>
  ): CommandHandler => {
    const fallback = legacyHandlers[name]
    return async (ctx) => {
      rejectRemoteSelectionFlags(
        ctx.flags,
        `\`mio ${name}\`. Run it on the host whose accounts you want to manage.`
      )
      if (await tryMagpie(ctx)) {
        return
      }
      await fallback(ctx)
    }
  }
  return {
    'account add': wrap('account add', (ctx) => tryHandleMagpieAccountAdd(ctx, runInTerminal)),
    'account list': wrap('account list', tryHandleMagpieAccountList),
    'account select': wrap('account select', tryHandleMagpieAccountSelect),
    'account rm': wrap('account rm', tryHandleMagpieAccountRemove)
  }
}
