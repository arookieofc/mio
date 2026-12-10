import { defineFixture } from '../../component-fixtures/component-fixture'
import type { ClaudeUsageScanState } from '../../../../shared/agent-usage/analytics/claude-usage-types'
import { UsageChangeSummarySection } from './UsageChangeSummarySection'
import { buildUsageOverview } from './usage-overview-model'
import type { UsageOverviewInput } from './usage-overview-types'

const WINDOW_DAYS = 30

function todayNoon(): Date {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  return date
}

const TODAY = todayNoon()

function localDay(offset: number): string {
  const date = new Date(TODAY)
  date.setDate(date.getDate() - offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

function dailyTokens(offset: number, scale: number): number {
  const weekday = new Date(`${localDay(offset)}T12:00:00`).getDay()
  const weekend = weekday === 0 || weekday === 6 ? 0.3 : 1
  const trend = 1 + (WINDOW_DAYS * 2 - offset) * 0.012
  return Math.round(scale * weekend * trend)
}

function claudeDaily(scale: number, offsetBase = 0, spanDays = WINDOW_DAYS) {
  return Array.from({ length: spanDays }, (_, index) => {
    const total = dailyTokens(index + offsetBase, scale)
    const cacheRead = Math.round(total * 0.68)
    const input = Math.round(total * 0.08)
    return {
      day: localDay(index + offsetBase),
      inputTokens: input,
      outputTokens: Math.round(total * 0.16),
      cacheReadTokens: cacheRead,
      cacheWriteTokens: total - input - cacheRead - Math.round(total * 0.16)
    }
  })
}

function codexDaily(scale: number, offsetBase = 0, spanDays = WINDOW_DAYS) {
  return Array.from({ length: spanDays }, (_, index) => {
    const total = dailyTokens(index + offsetBase, scale)
    const input = Math.round(total * 0.25)
    return {
      day: localDay(index + offsetBase),
      inputTokens: input,
      cachedInputTokens: Math.round(input * 0.4),
      outputTokens: total - input,
      reasoningOutputTokens: Math.round(total * 0.2),
      totalTokens: total
    }
  })
}

type ScanStateBase = Omit<ClaudeUsageScanState, 'hasAnyClaudeData'>

function scanState(enabled: boolean): ScanStateBase {
  return {
    enabled,
    isScanning: false,
    lastScanStartedAt: null,
    lastScanCompletedAt: 1_766_000_000_000,
    lastScanError: null
  }
}

function overviewInput(
  scale: number,
  priorScale: number,
  currentSpanDays = WINDOW_DAYS
): UsageOverviewInput {
  return {
    claude: {
      scanState: { ...scanState(true), hasAnyClaudeData: scale > 0 },
      summary: {
        scope: 'all',
        range: '30d',
        sessions: 42,
        turns: 210,
        zeroCacheReadTurns: 0,
        inputTokens: 900_000,
        outputTokens: 1_800_000,
        cacheReadTokens: 7_600_000,
        cacheWriteTokens: 400_000,
        cacheReuseRate: 0.8,
        estimatedCostUsd: 18.4,
        hasUnpricedModels: false,
        topModel: 'claude-sonnet-4-5',
        topProject: 'mio',
        hasAnyClaudeData: scale > 0
      },
      daily: [
        ...claudeDaily(priorScale, WINDOW_DAYS, currentSpanDays),
        ...claudeDaily(scale, 0, currentSpanDays)
      ]
    },
    codex: {
      scanState: { ...scanState(true), hasAnyCodexData: scale > 0 },
      summary: {
        scope: 'all',
        range: '30d',
        sessions: 18,
        events: 640,
        inputTokens: 2_100_000,
        cachedInputTokens: 900_000,
        outputTokens: 3_400_000,
        reasoningOutputTokens: 700_000,
        totalTokens: 5_500_000,
        estimatedCostUsd: 12.1,
        hasUnpricedModels: true,
        topModel: 'gpt-5.1-codex',
        topProject: 'orca',
        hasAnyCodexData: scale > 0
      },
      daily: [
        ...codexDaily(priorScale, WINDOW_DAYS, currentSpanDays),
        ...codexDaily(scale, 0, currentSpanDays)
      ]
    },
    opencode: {
      scanState: { ...scanState(false), hasAnyOpenCodeData: false },
      summary: null,
      daily: []
    },
    muse: {
      scanState: { ...scanState(false), hasAnyMuseData: false },
      summary: null,
      daily: []
    }
  }
}

export const normalDelta = defineFixture({
  width: 720,
  render: () => (
    <UsageChangeSummarySection overview={buildUsageOverview(overviewInput(120_000, 90_000))} />
  )
})

export const zeroBaseline = defineFixture({
  width: 720,
  render: () => (
    <UsageChangeSummarySection overview={buildUsageOverview(overviewInput(120_000, 0, 5))} />
  )
})

export const empty = defineFixture({
  width: 720,
  render: () => <UsageChangeSummarySection overview={buildUsageOverview(overviewInput(0, 0))} />
})

export const scanningAndFailed = defineFixture({
  width: 720,
  render: () => {
    const input = overviewInput(120_000, 90_000)
    input.codex.scanState = {
      ...scanState(true),
      hasAnyCodexData: true,
      isScanning: true,
      lastScanError: 'Codex logs could not be read.'
    }
    return <UsageChangeSummarySection overview={buildUsageOverview(input)} />
  }
})

export const expandedCaveats = defineFixture({
  width: 720,
  render: () => {
    const input = overviewInput(120_000, 90_000)
    input.codex.scanState = {
      ...scanState(true),
      hasAnyCodexData: true,
      isScanning: true,
      lastScanError: 'Codex logs could not be read.'
    }
    return <UsageChangeSummarySection overview={buildUsageOverview(input)} />
  },
  interact: (frame) => {
    const triggers = frame.querySelectorAll<HTMLElement>('[data-slot="collapsible-trigger"]')
    triggers[0]?.click()
    triggers[3]?.click()
  }
})

export const narrow = defineFixture({
  width: 360,
  render: () => (
    <UsageChangeSummarySection overview={buildUsageOverview(overviewInput(120_000, 90_000))} />
  )
})
