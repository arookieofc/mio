import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import {
  clampMagpieSessionsDays,
  listMagpieSessions,
  parseMagpieSessionsJson,
  readMagpieSessionsMessage
} from './magpie-sessions'

const SESSIONS_JSON = JSON.stringify({
  from: '2026-12-05',
  to: '2026-12-11',
  input: 274944894,
  output: 107679837,
  cache_read: 6069448658,
  cache_write: 0,
  cost: 1385.2364279229998,
  unpriced: ['qoder/kmodel_latest'],
  active: 830196,
  days_used: 7,
  days: [
    {
      date: '2026-12-05',
      input: 26983903,
      output: 2589721,
      cache_read: 781726617,
      cache_write: 0,
      cost: 70.41743635,
      active: 113948
    }
  ],
  models: [
    {
      name: 'mistral-vibe/zai-glm-5-3',
      input: 92241204,
      output: 90439866,
      cache_read: 550595008,
      cache_write: 0,
      cost: 604.1563971200001
    }
  ]
})

describe('parseMagpieSessionsJson', () => {
  it('parses totals, per-day rows and per-model rows', () => {
    const summary = parseMagpieSessionsJson(SESSIONS_JSON)
    expect(summary).toMatchObject({
      from: '2026-12-05',
      to: '2026-12-11',
      input: 274944894,
      cacheRead: 6069448658,
      cost: 1385.2364279229998,
      daysUsed: 7,
      unpriced: ['qoder/kmodel_latest']
    })
    expect(summary?.days[0]).toMatchObject({ date: '2026-12-05', cacheRead: 781726617 })
    expect(summary?.models[0]).toMatchObject({
      name: 'mistral-vibe/zai-glm-5-3',
      cost: 604.1563971200001
    })
  })

  it('returns null for empty or non-JSON output', () => {
    expect(parseMagpieSessionsJson('')).toBeNull()
    expect(parseMagpieSessionsJson('sessions read off')).toBeNull()
    expect(parseMagpieSessionsJson('[]')).toBeNull()
  })

  it('survives plugin noise around the JSON object', () => {
    const noisy = `plugin [info]: boot\n${SESSIONS_JSON}\n`
    expect(parseMagpieSessionsJson(noisy)?.daysUsed).toBe(7)
  })
})

describe('readMagpieSessionsMessage', () => {
  it('reads the first hint line from non-JSON output', () => {
    expect(readMagpieSessionsMessage('sessions read off')).toBe('sessions read off')
    expect(readMagpieSessionsMessage('')).toBeNull()
  })
})

describe('clampMagpieSessionsDays', () => {
  it('clamps to the supported 1..90 window', () => {
    expect(clampMagpieSessionsDays(undefined)).toBe(7)
    expect(clampMagpieSessionsDays(0)).toBe(1)
    expect(clampMagpieSessionsDays(500)).toBe(90)
    expect(clampMagpieSessionsDays(Number.NaN)).toBe(7)
  })
})

describe('listMagpieSessions', () => {
  it('runs sessions with clamped days through argv-only execution', async () => {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]): Promise<MagpieCliRunResult> => {
      calls.push(args)
      return { code: 0, stdout: SESSIONS_JSON, stderr: '', timedOut: false }
    })
    const result = await listMagpieSessions(400, { binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['sessions', '--days', '90', '--json']])
    expect(result.summary?.daysUsed).toBe(7)
    expect(result.message).toBeNull()
  })

  it('surfaces a hint message when reading is off', async () => {
    const runImpl = vi.fn(async (): Promise<MagpieCliRunResult> => ({
      code: 0,
      stdout: 'sessions read off',
      stderr: '',
      timedOut: false
    }))
    const result = await listMagpieSessions(7, { binaryPath: '/bin/magpie', runImpl })
    expect(result.summary).toBeNull()
    expect(result.message).toBe('sessions read off')
  })
})
