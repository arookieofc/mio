export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

export function nonEmptyString(value: unknown): string | null {
  return isNonEmptyString(value) ? value : null
}

export function optionalNonEmptyString(value: unknown): string | undefined {
  return isNonEmptyString(value) ? value : undefined
}
