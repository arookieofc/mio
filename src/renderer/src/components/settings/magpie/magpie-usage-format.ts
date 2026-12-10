import { uiDateTimeFormat, uiNumberFormat } from '@/i18n/ui-intl-formatters'

const INTEGER_FORMAT_OPTIONS: Intl.NumberFormatOptions = { maximumFractionDigits: 0 }
const TIMESTAMP_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short'
}

export function formatMagpieUsageNumber(value: number): string {
  return uiNumberFormat(INTEGER_FORMAT_OPTIONS).format(Math.round(value))
}

export function formatMagpieCompactTokens(value: number): string {
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(1)}k`
  }
  return String(Math.round(value))
}

export function formatMagpieCost(cost: number): string {
  if (cost <= 0) {
    return '$0.00'
  }
  return cost < 0.01 ? `$${cost.toFixed(4)}` : `$${cost.toFixed(2)}`
}

export function formatMagpieTimestamp(iso: string | null): string | null {
  if (!iso) {
    return null
  }
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? iso
    : uiDateTimeFormat(TIMESTAMP_FORMAT_OPTIONS).format(date)
}
