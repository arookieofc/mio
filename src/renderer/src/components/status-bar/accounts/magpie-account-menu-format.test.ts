import { describe, expect, it } from 'vitest'
import {
  filterMagpieAccountsForAgent,
  formatMagpieWindowSummary,
  parseMagpieAccountDisplay
} from './magpie-account-menu-format'
import type { MagpieSubscriptionAccount } from '../../../../../shared/magpie/magpie-types'

const SAMPLE_ACCOUNTS: MagpieSubscriptionAccount[] = [
  {
    agent: 'claude',
    user: 'alice@example.com · Acme Team',
    plan: 'Max',
    active: true,
    on: true,
    windows: [
      { name: '5h', used: 42, remaining: 58, resetsAt: null, display: null, unit: '%' },
      { name: '7d', used: 18, remaining: 82, resetsAt: null, display: null, unit: '%' },
      { name: 'extra', used: 5, remaining: 95, resetsAt: null, display: null, unit: '%' }
    ],
    readAt: null
  },
  {
    agent: 'codex',
    user: 'bob@example.com',
    plan: 'Plus',
    active: false,
    on: true,
    windows: [{ name: '5h', used: null, remaining: 75, resetsAt: null, display: null, unit: '%' }],
    readAt: null
  }
]

describe('magpie-account-menu-format', () => {
  it('filters subscription accounts case-insensitively by agent', () => {
    expect(filterMagpieAccountsForAgent(SAMPLE_ACCOUNTS, 'Claude')).toHaveLength(1)
    expect(filterMagpieAccountsForAgent(SAMPLE_ACCOUNTS, 'codex')[0]?.user).toBe('bob@example.com')
    expect(filterMagpieAccountsForAgent(SAMPLE_ACCOUNTS, 'gemini')).toHaveLength(0)
  })

  it('splits composite Magpie user strings into switch target, label, and detail', () => {
    expect(parseMagpieAccountDisplay(SAMPLE_ACCOUNTS[0])).toEqual({
      target: 'alice@example.com',
      label: 'alice@example.com',
      detail: 'Acme Team · Max'
    })
    expect(
      parseMagpieAccountDisplay({
        user: 'alice@example.com · Pro',
        plan: 'pro'
      })
    ).toEqual({
      target: 'alice@example.com',
      label: 'alice@example.com',
      detail: 'Pro'
    })
  })

  it('formats up to two quota windows for used vs remaining percentage display modes', () => {
    expect(formatMagpieWindowSummary(SAMPLE_ACCOUNTS[0].windows, 'used')).toBe('5h 42% · 7d 18%')
    expect(formatMagpieWindowSummary(SAMPLE_ACCOUNTS[0].windows, 'remaining')).toBe(
      '5h 58% · 7d 82%'
    )
    expect(formatMagpieWindowSummary(SAMPLE_ACCOUNTS[1].windows, 'used')).toBe('5h 25%')
    expect(formatMagpieWindowSummary([], 'used')).toBeNull()
  })
})
