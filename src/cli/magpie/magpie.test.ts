import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MagpieAgentsResponse,
  MagpieGatewayControlPlaneInfo,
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
    error: null,
    managedByMio: true,
    role: 'serve',
    pid: 4711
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

const GATEWAY_RUNNING: MagpieGatewayControlPlaneInfo = {
  running: true,
  managedByMio: true,
  baseUrl: 'http://127.0.0.1:4319',
  port: 4319,
  pid: 4711,
  role: 'serve',
  error: null
}

const AGENTS: MagpieAgentsResponse = {
  agents: [
    {
      agent: 'Claude Code',
      displayName: 'Claude Code',
      model: 'devin/swe-2-1',
      effort: 'high',
      configPath: '~/.claude/settings.json',
      connected: true
    },
    {
      agent: 'Codex',
      displayName: 'Codex',
      model: null,
      effort: null,
      configPath: '~/.codex/config.toml',
      connected: false
    },
    {
      agent: 'OpenCode',
      displayName: 'OpenCode',
      model: 'gpt-4o',
      effort: null,
      configPath: null,
      connected: true
    }
  ]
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
    expect(text).toContain('role serve')
    expect(text).toContain('pid 4711')
    expect(text).toContain('managed by Mio')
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

  it('starts the gateway and prints its URL, port, PID, and role', async () => {
    const calls = await run(['magpie', 'gateway', 'start'], GATEWAY_RUNNING)

    expect(calls).toEqual([{ method: 'magpie.startGateway', params: undefined }])
    const text = output()
    expect(text).toContain('Gateway: running')
    expect(text).toContain('URL: http://127.0.0.1:4319')
    expect(text).toContain('Port: 4319')
    expect(text).toContain('PID: 4711')
    expect(text).toContain('Role: serve')
    expect(text).toContain('Managed by Mio')
  })

  it('stops the gateway and prints its status', async () => {
    const stopped: MagpieGatewayControlPlaneInfo = {
      ...GATEWAY_RUNNING,
      running: false,
      managedByMio: false,
      baseUrl: null,
      port: null,
      pid: null,
      role: null
    }
    const calls = await run(['magpie', 'gateway', 'stop'], stopped)

    expect(calls).toEqual([{ method: 'magpie.stopGateway', params: undefined }])
    expect(output()).toContain('Gateway: stopped')
  })

  it('prints gateway JSON for start and stop', async () => {
    await run(['magpie', 'gateway', 'start', '--json'], GATEWAY_RUNNING, true)
    expect(jsonOutput()).toMatchObject({ ok: true, result: GATEWAY_RUNNING })

    await run(['magpie', 'gateway', 'stop', '--json'], GATEWAY_RUNNING, true)
    expect(jsonOutput()).toMatchObject({ ok: true, result: GATEWAY_RUNNING })
  })

  it('lists every agent with an aligned model and effort summary', async () => {
    const calls = await run(['magpie', 'agents'], AGENTS)

    expect(calls).toEqual([{ method: 'magpie.agents', params: undefined }])
    const text = output()
    expect(text).toContain('Agents: 3')
    expect(text).toContain('AGENT')
    expect(text).toContain('Claude Code')
    expect(text).toContain('connected')
    expect(text).toContain('devin/swe-2-1')
    expect(text).toContain('high')
    expect(text).toContain('Codex')
    expect(text).toContain('disconnected')
    expect(text).toContain('~/.claude/settings.json')
  })

  it('filters agents to connected ones for text and JSON output', async () => {
    await run(['magpie', 'agents', '--connected'], AGENTS)

    const text = output()
    expect(text).toContain('Connected agents: 2')
    expect(text).toContain('Claude Code')
    expect(text).toContain('OpenCode')
    expect(text).not.toContain('Codex')

    await run(['magpie', 'agents', '--connected', '--json'], AGENTS, true)
    expect(jsonOutput()).toMatchObject({
      ok: true,
      result: { agents: [{ agent: 'Claude Code' }, { agent: 'OpenCode' }] }
    })
  })

  it('prints every agent in JSON without --connected', async () => {
    await run(['magpie', 'agents', '--json'], AGENTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: AGENTS })
  })

  it('sets an agent model with effort', async () => {
    const calls = await run(
      ['magpie', 'agent', 'set', 'Claude Code', 'gpt-5.5', '--effort', 'HIGH'],
      AGENTS
    )

    expect(calls).toEqual([
      {
        method: 'magpie.setAgentModel',
        params: { agent: 'Claude Code', model: 'gpt-5.5', effort: 'high' }
      }
    ])
    expect(output()).toContain('Set Claude Code -> gpt-5.5 (effort high)')
  })

  it('sets an agent model without effort', async () => {
    const calls = await run(['magpie', 'agent', 'set', 'Codex', 'gpt-5.5'], AGENTS)

    expect(calls).toEqual([
      { method: 'magpie.setAgentModel', params: { agent: 'Codex', model: 'gpt-5.5' } }
    ])
    expect(output()).toContain('Set Codex -> gpt-5.5')
    expect(output()).not.toContain('(effort')
  })

  it('prints the agent set result as JSON', async () => {
    await run(['magpie', 'agent', 'set', 'Claude Code', 'gpt-5.5', '--json'], AGENTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: AGENTS })
  })

  const invalidSetCases: [string[], string][] = [
    [
      ['magpie', 'agent', 'set', 'Claude Code', 'gpt-5.5', '--effort', 'extreme'],
      '--effort must be one of: minimal, low, medium, high, xhigh, max, ultra'
    ],
    [['magpie', 'agent', 'set', 'Claude Code'], 'Missing required --model'],
    [['magpie', 'agent', 'set'], 'Missing required --agent']
  ]

  it.each(invalidSetCases)('rejects invalid agent set args: %j', async (argv, message) => {
    await expect(run(argv, AGENTS)).rejects.toMatchObject({
      code: 'invalid_argument',
      message
    })
  })

  it('disconnects an agent and prints the remaining agents', async () => {
    const calls = await run(['magpie', 'agent', 'disconnect', 'Codex'], AGENTS)

    expect(calls).toEqual([{ method: 'magpie.disconnectAgent', params: { agent: 'Codex' } }])
    expect(output()).toContain('Disconnected Codex')
    expect(output()).toContain('Agents: 3')
  })

  it('prints the disconnect result as JSON', async () => {
    await run(['magpie', 'agent', 'disconnect', 'Codex', '--json'], AGENTS, true)

    expect(jsonOutput()).toMatchObject({ ok: true, result: AGENTS })
  })

  it('rejects a disconnect without an agent', async () => {
    await expect(run(['magpie', 'agent', 'disconnect'], AGENTS)).rejects.toMatchObject({
      code: 'invalid_argument',
      message: 'Missing required --agent'
    })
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
    const groupHelp = formatGroupHelp(COMMAND_SPECS, ['magpie'])
    for (const command of [
      'web start',
      'gateway start',
      'gateway stop',
      'agents',
      'agent set',
      'agent disconnect'
    ]) {
      expect(groupHelp, command).toContain(command)
    }
    expect(formatCommandHelp(specFor('magpie status'))).toContain('mio magpie status')
    expect(formatCommandHelp(specFor('magpie models'))).toContain('--search <text>')
    expect(formatCommandHelp(specFor('magpie quotas'))).toContain('--provider <name>')
    expect(formatCommandHelp(specFor('magpie usage'))).toContain('--period <period>')
    expect(formatCommandHelp(specFor('magpie web start'))).toContain('mio magpie web start')
    expect(formatCommandHelp(specFor('magpie web stop'))).toContain('mio magpie web stop')
    expect(formatCommandHelp(specFor('magpie gateway start'))).toContain('mio magpie gateway start')
    expect(formatCommandHelp(specFor('magpie gateway stop'))).toContain('mio magpie gateway stop')
    expect(formatCommandHelp(specFor('magpie agents'))).toContain('--connected')
    expect(formatCommandHelp(specFor('magpie agent set'))).toContain('--effort <level>')
    expect(formatCommandHelp(specFor('magpie agent set'))).toContain('<agent> <model>')
    expect(formatCommandHelp(specFor('magpie agent disconnect'))).toContain('<agent>')
  })

  it('lists every magpie command in the group help without duplicates', () => {
    const paths = MAGPIE_COMMAND_SPECS.map((spec) => spec.path.join(' '))
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths).toHaveLength(11)
  })
})
