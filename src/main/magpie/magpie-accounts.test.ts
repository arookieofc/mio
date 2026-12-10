import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import {
  assertMagpieSwitchTarget,
  extractMagpieJsonArray,
  listMagpieAccounts,
  parseMagpieAccountsJson,
  refreshMagpieAccounts,
  switchMagpieAccount
} from './magpie-accounts'

const ACCOUNTS_JSON = JSON.stringify([
  {
    agent: 'codex',
    user: 'arookieofc@gmail.com',
    plan: 'pro',
    active: true,
    on: true,
    windows: [{ name: '7 days', used: 1, remaining: 99, resetsAt: '2026-12-17T15:27:14+08:00' }],
    readAt: '2026-12-11T04:38:44.7274432+08:00'
  },
  {
    agent: 'devin',
    user: 'gibsonh1991@outlook.com · My Team',
    active: false,
    on: true,
    windows: [
      {
        name: 'Credits',
        used: 1.4949999513333332,
        remaining: 98.50500004866667,
        display: '44.85 / 3000',
        unit: 'credits'
      }
    ],
    readAt: '2026-12-11T04:38:50.9118435+08:00'
  }
])

describe('parseMagpieAccountsJson', () => {
  it('parses accounts with quota windows', () => {
    const accounts = parseMagpieAccountsJson(ACCOUNTS_JSON)
    expect(accounts).toHaveLength(2)
    expect(accounts[0]).toMatchObject({
      agent: 'codex',
      user: 'arookieofc@gmail.com',
      plan: 'pro',
      active: true,
      on: true
    })
    expect(accounts[0]?.windows[0]).toMatchObject({
      name: '7 days',
      used: 1,
      remaining: 99,
      resetsAt: '2026-12-17T15:27:14+08:00'
    })
    expect(accounts[1]?.windows[0]).toMatchObject({
      name: 'Credits',
      display: '44.85 / 3000',
      unit: 'credits'
    })
  })

  it('skips plugin status lines before the JSON array', () => {
    const noisy = `2026/12/11 04:38:44 plugin [info]: proxy on\n${ACCOUNTS_JSON}\ntrailing noise`
    expect(parseMagpieAccountsJson(noisy)).toHaveLength(2)
  })

  it('returns an empty list for invalid or missing JSON', () => {
    expect(parseMagpieAccountsJson('')).toEqual([])
    expect(parseMagpieAccountsJson('not json at all')).toEqual([])
    expect(parseMagpieAccountsJson('{"unexpected": true}')).toEqual([])
  })

  it('drops accounts missing identity fields', () => {
    const rows = parseMagpieAccountsJson(
      JSON.stringify([{ agent: 'codex' }, { user: 'a@b.c' }, null])
    )
    expect(rows).toEqual([])
  })
})

describe('extractMagpieJsonArray', () => {
  it('returns null when no array brackets are present', () => {
    expect(extractMagpieJsonArray('plain text')).toBeNull()
  })
})

describe('assertMagpieSwitchTarget', () => {
  it('accepts emails, aliases, names and next', () => {
    expect(assertMagpieSwitchTarget('arookieofc@gmail.com')).toBe('arookieofc@gmail.com')
    expect(assertMagpieSwitchTarget('next')).toBe('next')
    expect(assertMagpieSwitchTarget('工作账户')).toBe('工作账户')
  })

  it('rejects empty, option-like, whitespace or control targets', () => {
    for (const value of [
      '',
      '   ',
      '-rf',
      '--verbose',
      'two words',
      'a\tb',
      'a\nb',
      ' leading',
      'trailing ',
      'x'.repeat(129)
    ]) {
      expect(() => assertMagpieSwitchTarget(value)).toThrow('Invalid account switch target')
    }
  })
})

describe('magpie accounts cli actions', () => {
  function runner(stdout = ACCOUNTS_JSON): {
    runImpl: (program: string, args: string[]) => Promise<MagpieCliRunResult>
    calls: string[][]
  } {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]) => {
      calls.push(args)
      return { code: 0, stdout, stderr: '', timedOut: false }
    })
    return { runImpl, calls }
  }

  it('lists accounts with the json flag', async () => {
    const { runImpl, calls } = runner()
    const accounts = await listMagpieAccounts(undefined, { binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['accounts', '--json']])
    expect(accounts).toHaveLength(2)
  })

  it('filters by agent when given', async () => {
    const { runImpl, calls } = runner()
    await listMagpieAccounts('codex', { binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['accounts', 'codex', '--json']])
  })

  it('switches and refreshes with argv-only execution', async () => {
    const { runImpl, calls } = runner()
    const options = { binaryPath: '/bin/magpie', runImpl }
    await switchMagpieAccount('codex', 'next', options)
    await refreshMagpieAccounts(options)
    expect(calls).toEqual([
      ['accounts', 'switch', 'codex', 'next'],
      ['accounts', 'refresh']
    ])
  })
})
