import type { HandlerContext } from '../dispatch/dispatch'
import { getRequiredStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'

export function splitCsvFlag(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
}

export function positiveIntFlag(
  flags: HandlerContext['flags'],
  name: string,
  max?: number
): number {
  const raw = getRequiredStringFlag(flags, name)
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1 || (max !== undefined && parsed > max)) {
    throw new RuntimeClientError(
      'invalid_argument',
      max !== undefined
        ? `--${name} must be an integer between 1 and ${max}`
        : `--${name} must be a positive integer`
    )
  }
  return parsed
}

export function optionalEnumFlag<T extends string>(
  value: string | undefined,
  allowed: ReadonlySet<string>,
  flagName: string
): T | undefined {
  if (value === undefined) {
    return undefined
  }
  const normalized = value.trim().toLowerCase()
  if (!allowed.has(normalized)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `--${flagName} must be one of: ${[...allowed].join(', ')}`
    )
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: verified in allowed set above.
  return normalized as T
}
