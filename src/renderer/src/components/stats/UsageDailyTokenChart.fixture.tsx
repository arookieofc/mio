import { defineFixture } from '../../component-fixtures/component-fixture'
import { ClaudeUsageDailyChart } from './ClaudeUsageDailyChart'
import { CodexUsageDailyChart } from './CodexUsageDailyChart'

const daily = Array.from({ length: 10 }, (_, index) => ({
  day: `2026-11-${String(index + 7).padStart(2, '0')}`,
  inputTokens: 40_000 + index * 9_000,
  outputTokens: 120_000 + ((index * 37_000) % 160_000),
  cacheReadTokens: 6_000_000 + ((index * 1_900_000) % 9_000_000),
  cacheWriteTokens: 400_000 + ((index * 210_000) % 700_000)
}))

const clickLegend = (index: number) => (frame: HTMLElement) => {
  frame.querySelectorAll<HTMLElement>('[data-slot="toggle"]')[index]?.click()
}

const pickWeekBucket = (frame: HTMLElement): void => {
  frame.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click()
}

export const allTypes = defineFixture({
  width: 720,
  render: () => <ClaudeUsageDailyChart daily={daily} />
})

export const cacheReadHidden = defineFixture({
  width: 720,
  render: () => <ClaudeUsageDailyChart daily={daily} />,
  interact: clickLegend(2)
})

export const weeklyBuckets = defineFixture({
  width: 720,
  render: () => <ClaudeUsageDailyChart daily={daily} />,
  interact: pickWeekBucket
})

/** Days up to the current week, so the trailing bucket renders its partial marker. */
const recentDaily = Array.from({ length: 12 }, (_, index) => ({
  day: new Date(Date.UTC(2026, 10, 27 + index)).toISOString().slice(0, 10),
  inputTokens: 40_000 + index * 9_000,
  outputTokens: 120_000 + ((index * 37_000) % 160_000),
  cacheReadTokens: 6_000_000 + ((index * 1_900_000) % 9_000_000),
  cacheWriteTokens: 400_000 + ((index * 210_000) % 700_000)
}))

export const weeklyIncomplete = defineFixture({
  width: 720,
  render: () => <ClaudeUsageDailyChart daily={recentDaily} />,
  interact: pickWeekBucket
})

export const dataTableOpen = defineFixture({
  width: 720,
  render: () => <ClaudeUsageDailyChart daily={daily} />,
  interact: (frame) => {
    frame.querySelector<HTMLElement>('[data-slot="collapsible-trigger"]')?.click()
  }
})

export const codexAllTypes = defineFixture({
  width: 720,
  render: () => (
    <CodexUsageDailyChart
      reasoningIncludedInOutput
      daily={daily.map((entry) => ({
        day: entry.day,
        inputTokens: entry.cacheReadTokens / 4 + entry.inputTokens,
        cachedInputTokens: entry.cacheReadTokens / 4,
        outputTokens: entry.outputTokens,
        reasoningOutputTokens: Math.round(entry.outputTokens / 3),
        totalTokens: entry.cacheReadTokens / 4 + entry.inputTokens + entry.outputTokens
      }))}
    />
  )
})
