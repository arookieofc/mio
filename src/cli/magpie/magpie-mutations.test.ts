import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  MagpieAccountsResponse,
  MagpieGroupsResponse,
  MagpiePresetsResponse,
  MagpieProviderTestResponse,
  MagpieProvidersResponse,
  MagpieRequestsResponse,
  MagpieRoutingGroupDetail
} from '../../shared/magpie/magpie-types'
import { normalizeCommandPositionals, parseArgs } from '../arguments/args'
import { specPaths } from '../discovery/command-spec'
import type { HandlerContext } from '../dispatch/dispatch'
import type { RuntimeClient } from '../runtime/client'
import { localSuccess } from '../runtime/local-success'
import { COMMAND_SPECS } from '../specs/index'
import { createMagpieMutationHandlers } from './magpie-mutations-handlers'

const PRESETS: MagpiePresetsResponse = {
  presets: [
    { section: 'vendors', name: 'DeepSeek', id: 'deepseek', added: false, requiresKey: true }
  ]
}

const PROVIDERS: MagpieProvidersResponse = {
  providers: [
    {
      name: 'DeepSeek',
      id: 'deepseek',
      custom: false,
      host: 'api.deepseek.com',
      signedInAs: 'API key',
      enabled: true,
      activeModels: 2,
      totalModels: 2,
      modelsFetchedAtHint: '1m ago',
      activeAgents: []
    }
  ]
}

const GROUP_DETAIL: MagpieRoutingGroupDetail = {
  name: 'Fast',
  id: 'group/fast',
  strategy: 'order',
  stays: 'session',
  note: 'Work pool',
  classifier: null,
  members: [{ id: 'deepseek/deepseek-chat', note: null, available: true }],
  rules: [{ index: 1, summary: 'tokens >= 100k -> deepseek/deepseek-chat' }]
}

const GROUPS: MagpieGroupsResponse = {
  groups: [
    {
      name: 'Fast',
      id: 'group/fast',
      strategy: 'order',
      rules: 1,
      readyMembers: 1,
      totalMembers: 1,
      members: [{ id: 'deepseek/deepseek-chat', available: true, note: null }],
      activeAgents: []
    }
  ]
}

const ACCOUNTS: MagpieAccountsResponse = { accounts: [] }
const TEST_RES: MagpieProviderTestResponse = { id: 'deepseek', ok: true, output: '200 OK' }
const REQUESTS: MagpieRequestsResponse = {
  window: '1h',
  requests: [
    {
      time: '2026-12-12T12:00:00Z',
      agent: 'claude',
      requestedModel: 'group/fast',
      provider: 'deepseek',
      model: 'deepseek-chat',
      servedModel: 'deepseek-chat',
      effort: 'high',
      inputTokens: 100,
      outputTokens: 50,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      reasoningTokens: 0,
      costUsd: 0.002,
      durationMs: 420,
      ttftMs: 120,
      status: 200,
      error: false,
      errorMessage: null,
      account: null,
      tries: 1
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

function output(): string {
  return String(vi.mocked(console.log).mock.calls.at(-1)?.[0])
}

async function runMutation(
  argv: string[],
  result: unknown,
  options: { json?: boolean; stdinKey?: string } = {}
): Promise<Call[]> {
  const calls: Call[] = []
  const call = vi.fn(async (method: string, params?: unknown) => {
    calls.push({ method, params })
    return localSuccess(result)
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: test stub only calls client.call.
  const client = { call } as unknown as RuntimeClient
  const handlers = createMagpieMutationHandlers({
    readKey: async () => options.stdinKey ?? 'sk-test-stdin-key'
  })
  const parsed = parse(argv)
  const handler = handlers[parsed.commandPath.join(' ')]
  if (!handler) {
    throw new Error(`No handler for ${argv.join(' ')}`)
  }
  const ctx: HandlerContext = {
    flags: parsed.flags,
    client,
    cwd: '/tmp',
    json: options.json ?? false,
    rawArgs: argv
  }
  await handler(ctx)
  return calls
}

describe('magpie mutation CLI handlers', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  it('lists presets and runs provider add, toggle, key, test, and rm', async () => {
    expect(await runMutation(['magpie', 'presets'], PRESETS)).toEqual([
      { method: 'magpie.presets', params: undefined }
    ])
    expect(output()).toContain('deepseek  DeepSeek  vendors  key-required')

    expect(
      await runMutation(['magpie', 'provider', 'add', 'deepseek', '--key-stdin'], PROVIDERS, {
        stdinKey: 'sk-123'
      })
    ).toEqual([
      {
        method: 'magpie.addProvider',
        params: { mode: 'preset', preset: 'deepseek', apiKey: 'sk-123' }
      }
    ])

    expect(
      await runMutation(
        [
          'magpie',
          'provider',
          'add',
          'My Relay',
          '--url',
          'https://relay.example.com/v1',
          '--endpoint',
          'anthropic',
          '--models',
          'm1,m2'
        ],
        PROVIDERS
      )
    ).toEqual([
      {
        method: 'magpie.addProvider',
        params: {
          mode: 'custom',
          name: 'My Relay',
          endpointKind: 'anthropic',
          url: 'https://relay.example.com/v1',
          models: 'm1,m2'
        }
      }
    ])

    expect(await runMutation(['magpie', 'provider', 'disable', 'deepseek'], PROVIDERS)).toEqual([
      { method: 'magpie.setProviderEnabled', params: { id: 'deepseek', enabled: false } }
    ])
    expect(
      await runMutation(['magpie', 'provider', 'key', 'deepseek'], PROVIDERS, {
        stdinKey: 'sk-new'
      })
    ).toEqual([{ method: 'magpie.setProviderKey', params: { id: 'deepseek', apiKey: 'sk-new' } }])
    expect(await runMutation(['magpie', 'provider', 'test', 'deepseek'], TEST_RES)).toEqual([
      { method: 'magpie.testProvider', params: { id: 'deepseek' } }
    ])
    expect(await runMutation(['magpie', 'provider', 'rm', 'deepseek'], PROVIDERS)).toEqual([
      { method: 'magpie.deleteProvider', params: { id: 'deepseek' } }
    ])
  })

  it('runs group show, add, set, rm, restore, and rule mutations', async () => {
    expect(await runMutation(['magpie', 'group', 'show', 'group/fast'], GROUP_DETAIL)).toEqual([
      { method: 'magpie.groupDetail', params: { id: 'group/fast' } }
    ])
    expect(output()).toContain('Fast (group/fast)')

    expect(
      await runMutation(
        [
          'magpie',
          'group',
          'add',
          'Fast',
          '--models',
          'a/1,b/2',
          '--routing',
          'order',
          '--stays',
          'session'
        ],
        GROUPS
      )
    ).toEqual([
      {
        method: 'magpie.addGroup',
        params: { name: 'Fast', models: ['a/1', 'b/2'], routing: 'order', stays: 'session' }
      }
    ])

    expect(await runMutation(['magpie', 'group', 'set', 'fast', '--note', ''], GROUPS)).toEqual([
      { method: 'magpie.updateGroup', params: { id: 'fast', note: '' } }
    ])

    expect(await runMutation(['magpie', 'group', 'rm', 'fast'], GROUPS)).toEqual([
      { method: 'magpie.deleteGroup', params: { id: 'fast' } }
    ])
    expect(await runMutation(['magpie', 'group', 'restore', 'auto-fast'], GROUPS)).toEqual([
      { method: 'magpie.restoreGroup', params: { id: 'auto-fast' } }
    ])

    expect(
      await runMutation(
        [
          'magpie',
          'group',
          'rule',
          'add',
          'fast',
          '--use',
          'a/1',
          '--tokens',
          '200k',
          '--images',
          '--compact'
        ],
        GROUP_DETAIL
      )
    ).toEqual([
      {
        method: 'magpie.addGroupRule',
        params: { groupId: 'fast', useModels: ['a/1'], tokens: '200k', images: true, compact: true }
      }
    ])
    expect(await runMutation(['magpie', 'group', 'rule', 'rm', 'fast', '1'], GROUP_DETAIL)).toEqual(
      [{ method: 'magpie.deleteGroupRule', params: { groupId: 'fast', index: 1 } }]
    )
    expect(
      await runMutation(['magpie', 'group', 'rule', 'mv', 'fast', '2', '1'], GROUP_DETAIL)
    ).toEqual([{ method: 'magpie.moveGroupRule', params: { groupId: 'fast', from: 2, to: 1 } }])
  })

  it('runs account forget and requests, and rejects invalid arguments locally', async () => {
    expect(
      await runMutation(['magpie', 'account', 'forget', 'claude', 'ada@acme.dev'], ACCOUNTS)
    ).toEqual([
      { method: 'magpie.forgetAccount', params: { agent: 'claude', target: 'ada@acme.dev' } }
    ])

    expect(
      await runMutation(
        ['magpie', 'requests', '--window', '1h', '--limit', '20', '--provider', 'deepseek'],
        REQUESTS
      )
    ).toEqual([
      {
        method: 'magpie.requests',
        params: { window: '1h', limit: 20, provider: 'deepseek' }
      }
    ])
    expect(output()).toContain('Requests (1h): 1')
    expect(output()).toContain('group/fast->deepseek-chat')

    await expect(
      runMutation(['magpie', 'provider', 'add', 'deepseek', '--endpoint', 'anthropic'], PROVIDERS)
    ).rejects.toMatchObject({ code: 'invalid_argument' })
    await expect(
      runMutation(['magpie', 'requests', '--window', '30d'], REQUESTS)
    ).rejects.toMatchObject({ code: 'invalid_argument' })
    await expect(
      runMutation(['magpie', 'requests', '--limit', '201'], REQUESTS)
    ).rejects.toMatchObject({ code: 'invalid_argument' })
    await expect(runMutation(['magpie', 'group', 'set', 'fast'], GROUPS)).rejects.toMatchObject({
      code: 'invalid_argument'
    })
  })
})
