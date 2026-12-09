import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { AutomationPrecheckResult } from './history/automation-run'
import type { BugfixRisk } from './bugfix-risk'

// A Git pathspec can select more files than the attested test inputs.
const inputPath = lazyZodSchema(() =>
  z
    .string()
    .min(1)
    .max(500)
    .refine(
      (value) =>
        value
          .split('/')
          .every((part) => part.length > 0 && !['.', '..', '.git'].includes(part.toLowerCase())) &&
        !Array.from(value).some((char) => char.charCodeAt(0) < 32 || '\\:*?[]'.includes(char))
    )
)

export const bugfixRegressionSchema = lazyZodSchema(() =>
  z
    .strictObject({
      criterion: z.string().trim().min(1).max(2000),
      command: z.string().trim().min(1).max(4000),
      inputs: z.array(inputPath).min(1).max(32),
      failure: z
        .string()
        .trim()
        .min(1)
        .max(500)
        .regex(/^[^\r\n]+$/),
      success: z
        .string()
        .trim()
        .min(1)
        .max(500)
        .regex(/^[^\r\n]+$/),
      verify: z.string().trim().min(1).max(4000)
    })
    .refine((spec) => spec.failure !== spec.success, 'Use distinct failure and success lines.')
)

export type BugfixRegression = z.output<typeof bugfixRegressionSchema>
export type RegressionPhase = 'baseline' | 'reproduce' | 'verify-fix'
export type RegressionEvidence = {
  phase: RegressionPhase
  acceptance?: BugfixRegression
  baselineSha?: string
  checkedSha?: string
  checkHash?: string
  baselineProbe?: AutomationPrecheckResult
  changeSummary?: string
  probe?: AutomationPrecheckResult
  verification?: AutomationPrecheckResult
  risk?: BugfixRisk
}
