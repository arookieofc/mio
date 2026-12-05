// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import * as usageSections from '../composition/status-bar-usage-sections'
import { ProviderSegment } from './StatusBarProviderSegment'
import { UsageOverflowChip } from './usage-overflow-chip'

vi.mock('@/components/ui/tooltip', () => ({
  TextTooltip: ({ children, text }: { children: ReactNode; text?: string }) => (
    <>
      {children}
      {text ? <div data-slot="tooltip-content">{text}</div> : null}
    </>
  )
}))

vi.mock('../composition/status-bar-usage-sections', async (importOriginal) => {
  const actual = await importOriginal<typeof usageSections>()
  return { ...actual, getStatusBarUsageSections: vi.fn(actual.getStatusBarUsageSections) }
})

const FABLE: ProviderRateLimits = {
  provider: 'claude',
  status: 'ok',
  session: null,
  weekly: null,
  fableWeekly: { usedPercent: 96, windowMinutes: 10_080, resetsAt: null, resetDescription: null },
  updatedAt: 1,
  error: null
}

const ANTIGRAVITY: ProviderRateLimits = {
  provider: 'antigravity',
  status: 'ok',
  session: null,
  weekly: null,
  buckets: [
    {
      name: 'Gemini models · 5h',
      group: 'Gemini models',
      windowName: '5h Limit Remaining',
      usedPercent: 25,
      windowMinutes: 300,
      resetsAt: null,
      resetDescription: null
    },
    {
      name: 'Gemini models · Weekly',
      group: 'Gemini models',
      windowName: 'Weekly Limit Remaining',
      usedPercent: 50,
      windowMinutes: 10_080,
      resetsAt: null,
      resetDescription: null
    }
  ],
  updatedAt: 1,
  error: null
}

beforeEach(() => vi.mocked(usageSections.getStatusBarUsageSections).mockClear())
afterEach(cleanup)

function chipTooltip(container: HTMLElement): string | null {
  return container.querySelector('[data-slot="tooltip-content"]')?.textContent ?? null
}

it('titles a compact chip from the sections it already derived', () => {
  const { container } = render(
    <ProviderSegment p={FABLE} mode="compact" display="used" hostLabel="build-box" />
  )
  expect(chipTooltip(container)).toBe('Claude Fable 96% used\nbuild-box')
  expect(usageSections.getStatusBarUsageSections).toHaveBeenCalledTimes(1)
})

it('builds no tooltip for an off-layout measuring chip', () => {
  const { container } = render(
    <ProviderSegment p={FABLE} mode="compact" display="used" measuring countdownActive={false} />
  )
  expect(chipTooltip(container)).toBeNull()
  expect(usageSections.getStatusBarUsageSections).toHaveBeenCalledTimes(1)
})

it('renders Antigravity model pools with concise window labels', () => {
  const { container } = render(<ProviderSegment p={ANTIGRAVITY} mode="verbose" display="used" />)
  expect(container.textContent).toContain('Gemini')
  expect(container.textContent).toContain('25% 5h')
  expect(container.textContent).toContain('50% wk')
  expect(container.textContent).not.toContain('Limit Remaining')
})

it('keeps naming hidden providers in the overflow chip tooltip', () => {
  const { container } = render(
    <UsageOverflowChip hidden={[FABLE]} providerCount={2} display="used" />
  )
  expect(chipTooltip(container)).toBe('Also: Claude Fable 96% used')
})
