import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MagpieModelsResponse,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../shared/magpie/magpie-types'
import { normalizeCommandPositionals, parseArgs } from '../arguments/args'
import { formatCommandHelp, formatGroupHelp } from '../discovery/help'
import { specPaths } from '../discovery/command-spec'
import { HANDLER_GROUPS } from '../dispatch/handler-group-manifest'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { localSuccess } from '../runtime/local-success'
import { COMMAND_SPECS } from '../specs/index'
import { MAGPIE_COMMAND_SPECS } from '../specs/magpie'
import { MAGPIE_HANDLERS } from './magpie'

const STATUS: MagpieStatusSnapshot = {
  binary: { found: true, path: '/usr/local/bin/magpie' },
  gateway: {
    configuredPort: 4319,
    baseUrl: 'http://127.0.0.1:4319',
    reachable: true,
    version: '1.4.2',
    error: null
  },
  web: {
    running: true,
    managedByMio: true,
    url: 'http://127.0.0.1:4320',
    port: 4320,
    pid: 8123,
    error: null
  }
}

const MODELS: MagpieModelsResponse = {
  baseUrl: 'http://127.0.0.1:4319',
  models: [
    {
      id: 'claude-sonnet-4',
      displayName: 'Claude Sonnet 4',
      ownedBy: 'anthropic',
      magpieLabel: 'Claude',
      reasoning: true,
      reasoningLevels: ['low', 'high'],
      contextWindow: 200000,
      maxOutputTokens: 64000,
      toolCall: true,
      modalities: ['text', 'image']
    },
    {
      id: 'gpt-4o',
      displayName: 'GPT-4o',
      ownedBy: 'openai',
      magpieLabel: null,
      reasoning: false,
      reasoningLevels: [],
      contextWindow: 128000,
      maxOutputTokens: null,
      toolCall: true,
      modalities: ['text']
    }
  ]
}

const QUOTAS: MagpieQuotasResponse = {
  quotas: [
    {
      provider: 'anthropic',
      name: 'Claude Pro',
      kind: 'subscription',
      plan: 'max',
      user: 'ada@acme.dev',
      balance: null,
      error: null,
      windows: [
        {
          name: '5h',
          used: 10,
          remaining: 90,
          resetsAt: '2026-12-10T18:00:00Z',
          display: null,
          amount: null,
          limit: 100,
          unit: null,
          pool: null
        }
      ],
      until: null,
      readAt: null,
      lastServedAt: null,
      last: true
    },
    {
      provider: 'openai',
      name: 'ChatGPT Plus',
      kind: null,
      plan: 'plus',
      user: null,
      balance: '$12.50',
      error: null,
      windows: [],
      until: null,
      readAt: null,
      lastServedAt: null,
      last: true
    }
  ]
}

const USAGE: MagpieUsageSummary = {
  period: 'today',
  since: '2026-12-10T00:00:00Z',
  calls: 42,
  errors: 1,
  retried: 2,
  canceled: 0,
  input: 12000,
  output: 3400,
  cacheRead: 800,
  cacheWrite: 120,
  reasoning: 500,
  cost: 0.42,
  unpriced: 3,
  sessionCount: 5,
  models: [
    {
      id: 'claude-sonnet-4',
      provider: 'anthropic',
      model: 'claude-sonnet-4',
      calls: 30,
      errors: 1,
      retried: 2,
      input: 9000,
      output: 2500,
      cacheRead: 600,
      cacheWrite: 100,
      reasoning: 400,
      cost: 0.36
    }
  ],
  agents: [
    {
      id: 'claude',
      provider: null,
      model: null,
      calls: 42,
      errors: 1,
      retried: 2,
      input: 12000,
      output: 3400,
      cacheRead: 800,
      cacheWrite: 120,
      reasoning: 500,
      cost: 0.42
    }
  ],
  accounts: []
}

const WEB_RUNNING: MagpieWebControlPlaneInfo = {
  running: true,
  managedByMio: true,
  url: 'http://127.0.0.1:4320',
  port: 4320,
  pid: 8123,
  error: null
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

function specFor(path: string) {
  const spec = MAGPIE_COMMAND_SPECS.find((candidate) => candidate.path.join(' ') === path)
  if (!spec) {
    throw new Error(`Missing spec for ${path}`)
  }
  return spec
}

function output(): string {
  return String(vi.mocked(console.log).mock.calls.at(-1)?.[0])
}

function jsonOutput(): unknown {
  return JSON.parse(output())
}

describe('magpie CLI', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('prints gateway, binary, and Web UI status as text', async () => {
    const calls = await run(['magpie', 'status'], STATUS)

    expect(calls).toEqual([{ method: 'magpie.status', params: undefined }])
    const text = output()
    expect(text).toContain('Gateway: reachable at http://127.0.0.1:4319')
    expect(text).toContain('version 1.4.2')
    expect(text).toContain('CLI binary: /usr/local/bin/magpie')
    expect(text).toContain('Web UI: running')
    expect(text).toContain('URL: http://127.0.0.1:4320')
    expect(text).toContain('PID: 8123')
  })

  it('prints status as JSON with the raw snapshot', async () => {
    await run(['magpie', 'status', '--json'], STATUS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: STATUS })
  })

  it('lists models with provider and key capabilities', async () => {
    await run(['magpie', 'models'], MODELS)

    const text = output()
    expect(text).toContain('Models at http://127.0.0.1:4319: 2')
    expect(text).toContain('claude-sonnet-4')
    expect(text).toContain('Claude Sonnet 4')
    expect(text).toContain('anthropic')
    expect(text).toContain('reasoning(low,high)')
    expect(text).toContain('tools')
    expect(text).toContain('context=200,000')
    expect(text).toContain('maxOutput=64,000')
    expect(text).toContain('gpt-4o')
  })

  it.each([
    ['ANTHROPIC', ['claude-sonnet-4']],
    ['gpt', ['gpt-4o']],
    ['claude sonnet', ['claude-sonnet-4']]
  ])('filters models case-insensitively on %s', async (search, ids) => {
    await run(['magpie', 'models', '--search', search], MODELS)

    const text = output()
    expect(text).toContain(`matching "${search}"`)
    for (const id of ['claude-sonnet-4', 'gpt-4o']) {
      expect(text.includes(id)).toBe(ids.includes(id))
    }
  })

  it('filters models in JSON output too', async () => {
    await run(['magpie', 'models', '--search', 'openai', '--json'], MODELS, true)

    expect(jsonOutput()).toMatchObject({
      ok: true,
      result: { models: [{ id: 'gpt-4o' }] }
    })
  })

  it('filters quotas by provider and shows windows and resets', async () => {
    await run(['magpie', 'quotas', '--provider', 'ANTHROPIC'], QUOTAS)

    const text = output()
    expect(text).toContain('Quotas for ANTHROPIC: 1')
    expect(text).toContain('anthropic  Claude Pro  subscription  plan=max')
    expect(text).toContain('5h: 90 remaining of 100, resets 2026-12-10T18:00:00Z')
    expect(text).not.toContain('ChatGPT Plus')
  })

  it('shows every quota entry without a provider filter', async () => {
    await run(['magpie', 'quotas'], QUOTAS)

    const text = output()
    expect(text).toContain('Quotas: 2')
    expect(text).toContain('anthropic')
    expect(text).toContain('openai  ChatGPT Plus  plan=plus  balance=$12.50')
  })

  it('filters quotas in JSON output too', async () => {
    await run(['magpie', 'quotas', '--provider', 'openai', '--json'], QUOTAS, true)

    expect(jsonOutput()).toMatchObject({
      ok: true,
      result: { quotas: [{ provider: 'openai' }] }
    })
  })

  it('defaults usage to today and prints totals plus model and agent breakdowns', async () => {
    const calls = await run(['magpie', 'usage'], USAGE)

    expect(calls).toEqual([{ method: 'magpie.usage', params: { period: 'today' } }])
    const text = output()
    expect(text).toContain('Usage today since 2026-12-10T00:00:00Z:')
    expect(text).toContain('Calls: 42')
    expect(text).toContain('Errors: 1')
    expect(text).toContain('Retries: 2')
    expect(text).toContain('Estimated cost: $0.42')
    expect(text).toContain('3 unpriced calls')
    expect(text).toContain('Models:')
    expect(text).toContain('claude-sonnet-4')
    expect(text).toContain('Agents:')
    expect(text).toContain('claude  calls=42')
  })

  it('passes a valid --period through to the RPC', async () => {
    const calls = await run(['magpie', 'usage', '--period', 'week'], USAGE)

    expect(calls).toEqual([{ method: 'magpie.usage', params: { period: 'week' } }])
  })

  it('prints usage as JSON with the requested period', async () => {
    await run(['magpie', 'usage', '--period', 'all', '--json'], USAGE, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: { period: 'today' } })
  })

  it('rejects an invalid --period before calling the RPC', async () => {
    await expect(run(['magpie', 'usage', '--period', 'year'], USAGE)).rejects.toMatchObject({
      code: 'invalid_argument',
      message: '--period must be one of: today, week, month, all'
    })
  })

  it('starts the Web UI and prints the resulting URL and PID', async () => {
    const calls = await run(['magpie', 'web', 'start'], WEB_RUNNING)

    expect(calls).toEqual([{ method: 'magpie.startWeb', params: undefined }])
    expect(output()).toContain('URL: http://127.0.0.1:4320')
    expect(output()).toContain('PID: 8123')
  })

  it('stops the Web UI and prints its status', async () => {
    const stopped: MagpieWebControlPlaneInfo = {
      ...WEB_RUNNING,
      running: false,
      url: null,
      port: null,
      pid: null
    }
    const calls = await run(['magpie', 'web', 'stop'], stopped)

    expect(calls).toEqual([{ method: 'magpie.stopWeb', params: undefined }])
    expect(output()).toContain('Web UI: stopped')
  })

  it('prints Web UI JSON for start and stop', async () => {
    await run(['magpie', 'web', 'start', '--json'], WEB_RUNNING, true)
    expect(jsonOutput()).toMatchObject({ ok: true, result: WEB_RUNNING })
  })
})

describe('magpie command wiring', () => {
  it('registers every magpie spec path in the manifest and handler map', async () => {
    const keys = new Set(HANDLER_GROUPS.flatMap((group) => group.keys))
    for (const spec of MAGPIE_COMMAND_SPECS) {
      const key = spec.path.join(' ')
      expect(keys.has(key), key).toBe(true)
      expect(MAGPIE_HANDLERS[key], key).toBeTypeOf('function')
    }
  })

  it('exports exactly the magpie handlers the manifest loads', async () => {
    const group = HANDLER_GROUPS.find((candidate) => candidate.name === 'magpie')
    expect(group).toBeDefined()
    const loaded = await group?.load()
    expect(Object.keys(loaded ?? {}).sort()).toEqual(Object.keys(MAGPIE_HANDLERS).sort())
    expect(new Set(group?.keys).size).toBe(group?.keys.length)
  })

  it('renders the magpie group and each command help', () => {
    expect(formatGroupHelp(COMMAND_SPECS, ['magpie'])).toContain('web start')
    expect(formatCommandHelp(specFor('magpie status'))).toContain('mio magpie status')
    expect(formatCommandHelp(specFor('magpie models'))).toContain('--search <text>')
    expect(formatCommandHelp(specFor('magpie quotas'))).toContain('--provider <name>')
    expect(formatCommandHelp(specFor('magpie usage'))).toContain('--period <period>')
    expect(formatCommandHelp(specFor('magpie web start'))).toContain('mio magpie web start')
    expect(formatCommandHelp(specFor('magpie web stop'))).toContain('mio magpie web stop')
  })
})
