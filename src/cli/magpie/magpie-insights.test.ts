import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MagpieAccountsResponse,
  MagpieLogsResponse,
  MagpieProvidersResponse,
  MagpieSessionsResponse
} from '../../shared/magpie/magpie-types'
import { normalizeCommandPositionals, parseArgs } from '../arguments/args'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { localSuccess } from '../runtime/local-success'
import { specPaths } from '../discovery/command-spec'
import { COMMAND_SPECS } from '../specs/index'
import { MAGPIE_HANDLERS } from './magpie'

const ACCOUNTS: MagpieAccountsResponse = {
  accounts: [
    {
      agent: 'Claude',
      user: 'ada@acme.dev',
      plan: 'max',
      active: true,
      on: true,
      windows: [
        {
          name: '5h',
          used: 10,
          remaining: 90,
          resetsAt: '2026-12-10T18:00:00Z',
          display: null,
          unit: null
        }
      ],
      readAt: null
    },
    {
      agent: 'Codex',
      user: 'grace@acme.dev',
      plan: null,
      active: false,
      on: false,
      windows: [],
      readAt: '2026-12-10T17:00:00Z'
    }
  ]
}

const PROVIDERS: MagpieProvidersResponse = {
  providers: [
    {
      name: 'Anthropic',
      id: 'anthropic',
      custom: false,
      host: 'api.anthropic.com',
      signedInAs: 'a**a@acme.dev',
      enabled: true,
      activeModels: 4,
      totalModels: 8,
      modelsFetchedAtHint: '5m ago',
      activeAgents: ['Claude']
    },
    {
      name: 'openai',
      id: 'openai',
      custom: true,
      host: null,
      signedInAs: null,
      enabled: false,
      activeModels: null,
      totalModels: 12,
      modelsFetchedAtHint: null,
      activeAgents: []
    }
  ]
}

const SESSIONS: MagpieSessionsResponse = {
  days: 7,
  available: true,
  message: null,
  summary: {
    from: '2026-12-04',
    to: '2026-12-10',
    input: 120000,
    output: 34000,
    cacheRead: 8000,
    cacheWrite: 1200,
    cost: 4.2,
    active: 7,
    daysUsed: 5,
    unpriced: [],
    days: [],
    models: [
      {
        name: 'claude-sonnet-4',
        input: 90000,
        output: 25000,
        cacheRead: 6000,
        cacheWrite: 1000,
        cost: 3.6
      }
    ]
  }
}

const LOGS: MagpieLogsResponse = {
  lines: ['2026-12-10T18:00:00Z gateway listening on 4319', '2026-12-10T18:00:01Z catalog synced']
}

type Call = { method: string; params: unknown }

function parse(argv: string[]) {
  return normalizeCommandPositionals(
    COMMAND_SPECS,
    parseArgs(
      argv,
      COMMAND_SPECS.flatMap((spec) => specPaths(spec)),
      COMMAND_SPECS
    )
  )
}

function context(
  argv: string[],
  result: unknown,
  json = false
): { ctx: HandlerContext; calls: Call[] } {
  const calls: Call[] = []
  const call = vi.fn(async (method: string, params?: unknown) => {
    calls.push({ method, params })
    return localSuccess(result)
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: handlers only call client.call.
  const client = { call } as unknown as RuntimeClient
  return {
    ctx: { flags: parse(argv).flags, client, cwd: '/tmp', json, rawArgs: argv },
    calls
  }
}

async function run(argv: string[], result: unknown, json = false): Promise<Call[]> {
  const handler = MAGPIE_HANDLERS[parse(argv).commandPath.join(' ')]
  if (!handler) {
    throw new Error(`No handler for ${argv.join(' ')}`)
  }
  const { ctx, calls } = context(argv, result, json)
  await handler(ctx)
  return calls
}

function output(): string {
  return String(vi.mocked(console.log).mock.calls.at(-1)?.[0])
}

function jsonOutput(): unknown {
  return JSON.parse(output())
}

describe('magpie accounts CLI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('lists accounts with user, plan, state, and quota windows', async () => {
    const calls = await run(['magpie', 'accounts'], ACCOUNTS)

    expect(calls).toEqual([{ method: 'magpie.accounts', params: {} }])
    const text = output()
    expect(text).toContain('Accounts: 2')
    expect(text).toContain('Claude  ada@acme.dev  plan=max  active  on')
    expect(text).toContain('5h: 90 remaining, resets 2026-12-10T18:00:00Z')
    expect(text).toContain('Codex  grace@acme.dev  inactive  off')
  })

  it('passes --agent through to the RPC', async () => {
    const calls = await run(['magpie', 'accounts', '--agent', 'Claude'], ACCOUNTS)

    expect(calls).toEqual([{ method: 'magpie.accounts', params: { agent: 'Claude' } }])
  })

  it('prints accounts as JSON', async () => {
    await run(['magpie', 'accounts', '--json'], ACCOUNTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: ACCOUNTS })
  })

  it('prints an empty accounts notice', async () => {
    await run(['magpie', 'accounts'], { accounts: [] })

    expect(output()).toContain('No accounts found.')
  })

  it('switches an account from positional agent and target', async () => {
    const calls = await run(['magpie', 'account', 'switch', 'Claude', 'work'], ACCOUNTS)

    expect(calls).toEqual([
      { method: 'magpie.switchAccount', params: { agent: 'Claude', target: 'work' } }
    ])
    expect(output()).toContain('Switched Claude -> work')
    expect(output()).toContain('Accounts: 2')
  })

  it('prints the account switch result as JSON', async () => {
    await run(['magpie', 'account', 'switch', 'Claude', 'work', '--json'], ACCOUNTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: ACCOUNTS })
  })

  it.each([
    [['magpie', 'account', 'switch'], 'Missing required --agent'],
    [['magpie', 'account', 'switch', 'Claude'], 'Missing required --target']
  ])('rejects invalid account switch args: %j', async (argv, message) => {
    await expect(run(argv, ACCOUNTS)).rejects.toMatchObject({
      code: 'invalid_argument',
      message
    })
  })

  it('refreshes accounts and prints the result', async () => {
    const calls = await run(['magpie', 'account', 'refresh'], ACCOUNTS)

    expect(calls).toEqual([{ method: 'magpie.refreshAccounts', params: undefined }])
    expect(output()).toContain('Refreshed account sign-ins')
    expect(output()).toContain('Accounts: 2')
  })

  it('prints the account refresh result as JSON', async () => {
    await run(['magpie', 'account', 'refresh', '--json'], ACCOUNTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: ACCOUNTS })
  })
})

describe('magpie providers CLI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('lists providers with sign-in, enabled state, models, and agents', async () => {
    const calls = await run(['magpie', 'providers'], PROVIDERS)

    expect(calls).toEqual([{ method: 'magpie.providers', params: undefined }])
    const text = output()
    expect(text).toContain('Providers: 2')
    expect(text).toContain(
      'anthropic  Anthropic  host=api.anthropic.com  as=a**a@acme.dev  enabled'
    )
    expect(text).toContain('models=4/8')
    expect(text).toContain('agents=Claude')
    expect(text).toContain('openai  signed out  disabled  custom  models=12')
  })

  it('prints providers as JSON', async () => {
    await run(['magpie', 'providers', '--json'], PROVIDERS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: PROVIDERS })
  })

  it('prints an empty providers notice', async () => {
    await run(['magpie', 'providers'], { providers: [] })

    expect(output()).toContain('No providers found.')
  })
})

describe('magpie sessions CLI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('summarizes sessions with range, cost, tokens, active days, and top models', async () => {
    const calls = await run(['magpie', 'sessions'], SESSIONS)

    expect(calls).toEqual([{ method: 'magpie.sessions', params: {} }])
    const text = output()
    expect(text).toContain('Sessions over 7 days:')
    expect(text).toContain('Range: 2026-12-04 .. 2026-12-10')
    expect(text).toContain('input 120,000')
    expect(text).toContain('output 34,000')
    expect(text).toContain('Estimated cost: $4.20')
    expect(text).toContain('Active days: 5 of 7')
    expect(text).toContain('Top models:')
    expect(text).toContain('claude-sonnet-4  input=90,000  output=25,000  cost=$3.60')
  })

  it('passes a valid --days through to the RPC', async () => {
    const calls = await run(['magpie', 'sessions', '--days', '30'], SESSIONS)

    expect(calls).toEqual([{ method: 'magpie.sessions', params: { days: 30 } }])
  })

  it('prints sessions as JSON', async () => {
    await run(['magpie', 'sessions', '--days', '30', '--json'], SESSIONS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: { days: 7, available: true } })
  })

  it('renders an unavailable notice without a summary', async () => {
    const unavailable: MagpieSessionsResponse = {
      days: 7,
      available: false,
      message: 'session tracking is off',
      summary: null
    }
    await run(['magpie', 'sessions'], unavailable)

    expect(output()).toContain('Unavailable: session tracking is off')
  })

  it.each(['0', '91', '1.5', 'abc'])('rejects invalid --days %s before the RPC', async (days) => {
    await expect(run(['magpie', 'sessions', '--days', days], SESSIONS)).rejects.toMatchObject({
      code: 'invalid_argument'
    })
  })

  it('names the bounds for out-of-range --days', async () => {
    await expect(run(['magpie', 'sessions', '--days', '91'], SESSIONS)).rejects.toMatchObject({
      code: 'invalid_argument',
      message: '--days must be an integer between 1 and 90'
    })
  })
})

describe('magpie logs CLI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('prints the returned log lines', async () => {
    const calls = await run(['magpie', 'logs'], LOGS)

    expect(calls).toEqual([{ method: 'magpie.logs', params: {} }])
    expect(output()).toContain('gateway listening on 4319')
    expect(output()).toContain('catalog synced')
  })

  it('passes a valid --lines through to the RPC', async () => {
    const calls = await run(['magpie', 'logs', '--lines', '100'], LOGS)

    expect(calls).toEqual([{ method: 'magpie.logs', params: { lines: 100 } }])
  })

  it('prints logs as JSON', async () => {
    await run(['magpie', 'logs', '--lines', '10', '--json'], LOGS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: LOGS })
  })

  it('prints an empty logs notice', async () => {
    await run(['magpie', 'logs'], { lines: [] })

    expect(output()).toContain('No log lines.')
  })

  it.each(['0', '201', '2.5', 'abc'])(
    'rejects invalid --lines %s before the RPC',
    async (lines) => {
      await expect(run(['magpie', 'logs', '--lines', lines], LOGS)).rejects.toMatchObject({
        code: 'invalid_argument'
      })
    }
  )

  it('names the bounds for out-of-range --lines', async () => {
    await expect(run(['magpie', 'logs', '--lines', '0'], LOGS)).rejects.toMatchObject({
      code: 'invalid_argument',
      message: '--lines must be an integer between 1 and 200'
    })
  })
})
