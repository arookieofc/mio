import * as z from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'

export type OrcaProfileStateReadResult =
  | { status: 'missing' }
  | { status: 'failed'; error: string }
  | { status: 'ok'; state: Record<string, unknown>; revision: number }

export function orcaProfileStateReadFailure(
  error = 'Unable to read Orca profile database.'
): OrcaProfileStateReadResult {
  return { status: 'failed', error }
}

const resultSchema = lazyZodSchema(() =>
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('missing') }),
    z.object({ status: z.literal('failed'), error: z.string() }),
    z.object({
      status: z.literal('ok'),
      state: z.record(z.string(), z.unknown()),
      revision: z.number()
    })
  ])
)

// Validate structured-clone replies at the worker boundary.
export function parseOrcaProfileStateReadResult(value: unknown): OrcaProfileStateReadResult | null {
  const parsed = resultSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
