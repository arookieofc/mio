import { useState } from 'react'
import { defineFixture } from '../../component-fixtures/component-fixture'
import { UsageDateRangePicker } from './UsageDateRangePicker'
import {
  ALL_USAGE_DATES,
  usagePresetRange,
  type UsageDateBounds,
  type UsageDateRange
} from './usage-date-range-model'

const TODAY = new Date(2026, 9, 17)
const BOUNDS: UsageDateBounds = { minDay: '2026-06-01', maxDay: '2026-10-17' }
const CUSTOM: UsageDateRange = { preset: 'custom', startDay: '2026-10-01', endDay: '2026-10-14' }

function Picker({
  initialRange,
  bounds = BOUNDS
}: {
  initialRange: UsageDateRange
  bounds?: UsageDateBounds
}) {
  const [range, setRange] = useState(initialRange)
  return <UsageDateRangePicker range={range} bounds={bounds} today={TODAY} onChange={setRange} />
}

function openCalendar(frame: HTMLElement): void {
  frame.querySelector<HTMLButtonElement>('[data-usage-date-range-trigger]')?.click()
}

export const presetActive = defineFixture({
  width: 410,
  render: () => <Picker initialRange={usagePresetRange('30d', BOUNDS)} />
})

export const customRangeOpen = defineFixture({
  width: 410,
  render: () => <Picker initialRange={CUSTOM} />,
  interact: openCalendar
})

export const reverseHoverPreview = defineFixture({
  width: 410,
  render: () => <Picker initialRange={CUSTOM} />,
  interact: async (frame) => {
    openCalendar(frame)
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const start = document.querySelector<HTMLButtonElement>('[data-day="2026-9-16"]')
    start?.focus()
    start?.click()
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    document
      .querySelector('[data-day="2026-9-6"]')
      ?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
  }
})

export const emptyOrNarrow = defineFixture({
  width: 220,
  render: () => (
    <Picker initialRange={ALL_USAGE_DATES} bounds={{ minDay: null, maxDay: '2026-10-17' }} />
  ),
  interact: openCalendar
})
