import { nonEmptyString } from '../text/non-empty-string'

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function copyRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null
}

export function readNonEmptyStringField(
  source: Record<string, unknown>,
  key: string
): string | null {
  return nonEmptyString(source[key])
}
