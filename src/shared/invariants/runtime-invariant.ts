export class InvariantViolationError extends Error {
  constructor(message: string) {
    super(`Invariant violation: ${message}`)
    this.name = 'InvariantViolationError'
  }
}

export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new InvariantViolationError(message)
  }
}

export function assertNever(value: never, context?: string): never {
  const detail = context ? `${context}: ` : ''
  throw new InvariantViolationError(`${detail}unexpected value ${JSON.stringify(value)}`)
}
