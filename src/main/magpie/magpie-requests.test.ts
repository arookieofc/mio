import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import { listMagpieRequests, parseMagpieUsageCsv } from './magpie-requests'

const CSV_SAMPLE = [
  'time,agent,requested_model,provider,host,model,served_model,swapped,effort,input_tokens,output_tokens,cache_write_tokens,cache_read_tokens,reasoning_tokens,cost_usd,duration_ms,ttft_ms,status,error,session,kind,provider_key_id,provider_key_name,provider_account,route_id,request_id,endpoint,error_message,error_type,source,rejected,session_provider,session_account,session_official_login,caller_key_id,caller_key_name,response_id,upstream,cache_write_5m_tokens,cache_write_1h_tokens,tries,handed_on,tier_asked,tier_sent,tier_served,upstream_stop,credits,sent_model',
  '2026-12-12T20:32:25+08:00,mio_desktop,codex/gpt-6.3-astra,codex,chatgpt.com as user@example.com,gpt-6.3-astra,gpt-6.3-astra,false,high,0,0,0,0,0,,8204,,529,true,sess-1,,,,user@example.com,1,,/v1/responses,"ChatGPT: {""type"":""service_unavailable_error"",""secret"":""Bearer tok_123456""}",service_unavailable_error,,false,,,false,,,resp_1,,0,0,2,false,,,,,,',
  '2026-12-12T20:32:10+08:00,claude,group/fast,anthropic,api.anthropic.com,claude-sonnet-4,claude-sonnet-4-5,true,medium,260,178,0,128640,12,0.060656,10438,10259,200,false,sess-2,,,,ada@acme.dev,2,,/v1/messages,,,,false,,,false,,,resp_2,,0,0,,false,,,,completed,,',
  ''
].join('\n')

describe('parseMagpieUsageCsv', () => {
  it('parses RFC-4180 CSV rows, preserves quoted errors, and redacts secrets', () => {
    const entries = parseMagpieUsageCsv(CSV_SAMPLE, 50)
    expect(entries).toHaveLength(2)

    expect(entries[0]).toMatchObject({
      time: '2026-12-12T20:32:25+08:00',
      agent: 'mio_desktop',
      requestedModel: 'codex/gpt-6.3-astra',
      provider: 'codex',
      servedModel: 'gpt-6.3-astra',
      effort: 'high',
      inputTokens: 0,
      outputTokens: 0,
      costUsd: null,
      durationMs: 8204,
      ttftMs: null,
      status: 529,
      error: true,
      account: 'user@example.com',
      tries: 2
    })
    expect(entries[0]?.errorMessage).toContain('service_unavailable_error')
    expect(entries[0]?.errorMessage).not.toContain('tok_123456')
    expect(entries[0]?.errorMessage).toContain('Bearer \u2026')

    expect(entries[1]).toMatchObject({
      agent: 'claude',
      requestedModel: 'group/fast',
      servedModel: 'claude-sonnet-4-5',
      inputTokens: 260,
      outputTokens: 178,
      cacheReadTokens: 128640,
      reasoningTokens: 12,
      costUsd: 0.060656,
      durationMs: 10438,
      ttftMs: 10259,
      status: 200,
      error: false,
      errorMessage: null
    })
  })

  it('caps parsed rows at the clamped limit', () => {
    expect(parseMagpieUsageCsv(CSV_SAMPLE, 1)).toHaveLength(1)
  })
})

describe('listMagpieRequests', () => {
  it('passes window, provider, and account filters and rejects invalid windows', async () => {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]): Promise<MagpieCliRunResult> => {
      calls.push(args)
      return { code: 0, stdout: CSV_SAMPLE, stderr: '', timedOut: false }
    })

    const res = await listMagpieRequests(
      { window: '24h', limit: 10, provider: 'codex', account: 'user@example.com' },
      { binaryPath: '/bin/magpie', runImpl }
    )
    expect(calls).toEqual([
      ['usage', '--csv', '--last', '24h', '--provider', 'codex', '--account', 'user@example.com']
    ])
    expect(res.window).toBe('24h')
    expect(res.requests).toHaveLength(2)

    await expect(
      listMagpieRequests(
        // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: deliberately pass an invalid window at runtime to exercise validation.
        { window: '30d' as '1h' },
        { binaryPath: '/bin/magpie', runImpl }
      )
    ).rejects.toThrow('Invalid requests window')
  })
})
