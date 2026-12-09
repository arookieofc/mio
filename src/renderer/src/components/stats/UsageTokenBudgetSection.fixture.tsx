import { defineFixture } from '../../component-fixtures/component-fixture'
import { UsageTokenBudgetSection } from './UsageTokenBudgetSection'

const days = Array.from({ length: 18 }, (_, index) => {
  const dayNumber = index + 1
  const base = 380_000 + index * 42_000
  const spike = index === 6 || index === 13 ? 900_000 : 0
  return {
    day: `2026-11-${String(dayNumber).padStart(2, '0')}`,
    tokens: base + spike
  }
})

const setThreshold = (value: string) => (frame: HTMLElement) => {
  const input = frame.querySelector<HTMLInputElement>('input[type="number"]')
  if (!input) {
    return
  }
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

export const defaultThreshold = defineFixture({
  width: 640,
  render: () => <UsageTokenBudgetSection days={days} />
})

export const allWithin = defineFixture({
  width: 640,
  render: () => <UsageTokenBudgetSection days={days} />,
  interact: setThreshold('2000000')
})

export const narrow = defineFixture({
  width: 360,
  render: () => <UsageTokenBudgetSection days={days} />
})
