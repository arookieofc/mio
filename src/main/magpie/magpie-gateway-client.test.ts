import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchMagpieModels,
  fetchMagpieQuotas,
  fetchMagpieUsage,
  probeMagpieGateway
} from './magpie-gateway-client'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('magpie-gateway-client', () => {
  it('validates /api/hello identity and reports errors cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ name: 'magpie', version: '0.1.5837' })))
    )
    expect(await probeMagpieGateway('http://127.0.0.1:3425')).toEqual({
      reachable: true,
      version: '0.1.5837',
      error: null
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ name: 'other-service', version: '1.0' })))
    )
    const wrongService = await probeMagpieGateway('http://127.0.0.1:3425')
    expect(wrongService.reachable).toBe(false)
    expect(wrongService.error).toContain('Magpie gateway')
  })

  it('normalizes /v1/models payloads including reasoning levels and routing labels', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              data: [
                {
                  id: 'smart-default',
                  owned_by: 'magpie',
                  magpie_label: 'Routing Group',
                  reasoning: true,
                  reasoning_levels: ['medium', 'high'],
                  supported_reasoning_levels: ['high', 'max'],
                  context_window: 200000,
                  max_output_tokens: 16384,
                  tool_call: true,
                  modalities: ['text', 'image']
                }
              ]
            })
          )
      )
    )

    const models = await fetchMagpieModels('http://127.0.0.1:3425')
    expect(models).toEqual([
      {
        id: 'smart-default',
        displayName: 'smart-default',
        ownedBy: 'magpie',
        magpieLabel: 'Routing Group',
        reasoning: true,
        reasoningLevels: ['medium', 'high', 'max'],
        contextWindow: 200000,
        maxOutputTokens: 16384,
        toolCall: true,
        modalities: ['text', 'image']
      }
    ])
  })

  it('normalizes /v1/magpie/quotas and tolerates non-array windows', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              object: 'list',
              data: [
                {
                  provider: 'codex',
                  name: 'Codex',
                  kind: 'subscription',
                  plan: 'Plus',
                  user: 'dev@example.com',
                  windows: [
                    { name: '5 hours', used: 20, remaining: 80, resetsAt: '2026-12-06T18:00:00Z' }
                  ],
                  lastServedAt: '2026-12-06T15:00:00Z',
                  last: true
                },
                {
                  provider: 'claude',
                  name: 'Claude',
                  windows: ''
                }
              ]
            })
          )
      )
    )

    const quotas = await fetchMagpieQuotas('http://127.0.0.1:3425')
    expect(quotas).toHaveLength(2)
    expect(quotas[0]).toMatchObject({
      provider: 'codex',
      plan: 'Plus',
      last: true,
      windows: [{ name: '5 hours', used: 20, remaining: 80 }]
    })
    expect(quotas[1].windows).toEqual([])
  })

  it('requests /v1/magpie/usage with period and maps usage totals', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            period: 'week',
            since: '2026-11-30T00:00:00Z',
            calls: 42,
            errors: 1,
            retried: 2,
            canceled: 0,
            input: 12000,
            output: 3400,
            cache_read: 8000,
            cache_write: 500,
            reasoning: 900,
            cost: 0.345,
            unpriced: 1,
            sessionCount: 6,
            models: [
              { id: 'gpt-5', calls: 42, input: 12000, output: 3400, cache_read: 8000, cost: 0.345 }
            ]
          })
        )
    )
    vi.stubGlobal('fetch', fetchMock)

    const usage = await fetchMagpieUsage('http://127.0.0.1:3425', 'week')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:3425/v1/magpie/usage?period=week',
      expect.objectContaining({ method: 'GET' })
    )
    expect(usage).toMatchObject({
      period: 'week',
      calls: 42,
      cacheRead: 8000,
      cacheWrite: 500,
      sessionCount: 6
    })
    expect(usage.models[0]).toMatchObject({ id: 'gpt-5', cacheRead: 8000 })
  })

  it('throws readable errors on non-OK gateway responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('gateway busy', { status: 503 }))
    )
    await expect(fetchMagpieModels('http://127.0.0.1:3425')).rejects.toThrow(
      'HTTP 503: gateway busy'
    )
  })
})
