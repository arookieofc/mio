import * as z from 'zod'
import type { HarnessPolicy } from './harness-policy'

export function harnessPolicySchema(): z.ZodType<HarnessPolicy> {
  const mode = z.enum(['block', 'warn', 'off'])
  return z.strictObject({
    preset: z.enum(['off', 'standard', 'google-cl', 'custom']),
    rules: z.strictObject({
      commitFormat: z.strictObject({
        mode,
        style: z.enum(['off', 'conventional', 'google-cl', 'custom']),
        maxSubjectLength: z.number().int().min(1).max(500),
        requireWhyBody: z.boolean(),
        customPattern: z.string().max(1000).optional()
      }),
      commitPerFeature: z.strictObject({ mode }),
      preCommitGate: z.strictObject({
        mode,
        forbidNoVerify: z.boolean(),
        commands: z.array(z.string().trim().min(1).max(4000)).max(20)
      })
    })
  })
}
