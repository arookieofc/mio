import { z } from 'zod'
import { bugfixRegressionSchema } from '../../../../../../shared/automations/bugfix-regression'
import { lazyZodSchema } from '../../../../../../shared/schema/lazy-zod-schema'
import { OptionalString } from '../../../../../../shared/rpc-contract/rpc-param-primitives'
import { ORCHESTRATION_PROGRESS_NOTE_MAX } from '../../../../../../shared/rpc-contract/orchestration/orchestration-params'

const TASK_STATUSES = ['pending', 'ready', 'dispatched', 'completed', 'failed', 'blocked'] as const

export const TaskUpdateParams = lazyZodSchema(() =>
  z
    .object({
      id: OptionalString,
      status: z
        .enum(TASK_STATUSES, {
          error: `Invalid --status; expected one of: ${TASK_STATUSES.join(', ')}`
        })
        .optional(),
      route: z
        .union([
          z.strictObject({
            next: z.array(z.string().min(1).max(64)).max(32),
            acceptance: bugfixRegressionSchema.optional(),
            reason: z.string().trim().min(1).max(500).optional()
          }),
          z.strictObject({ hold: z.string().trim().min(1).max(500) }),
          z.strictObject({
            verifyGitHub: z.literal(true),
            pr: z.number().int().positive().max(2147483647).optional()
          })
        ])
        .optional(),
      result: OptionalString,
      note: z
        .string()
        .trim()
        .min(1, '--note cannot be empty.')
        .max(
          ORCHESTRATION_PROGRESS_NOTE_MAX,
          `Progress note must be at most ${ORCHESTRATION_PROGRESS_NOTE_MAX} characters.`
        )
        .optional(),
      run: OptionalString,
      callerTerminalHandle: OptionalString,
      senderPaneKey: OptionalString
    })
    .superRefine((params, ctx) => {
      const hasStatus = params.status !== undefined
      const hasNote = params.note !== undefined
      if (params.route) {
        if (!params.id || hasStatus || hasNote || params.result !== undefined) {
          ctx.addIssue({
            code: 'custom',
            message: 'Routing requires a task id and a single routing decision.'
          })
        }
        return
      }
      if (hasStatus === hasNote) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: hasStatus
            ? '--note is for passive worker updates and cannot be combined with --status.'
            : 'Choose --status or --note.'
        })
        return
      }
      if (hasStatus && !params.id) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Missing --id' })
      }
      if (hasNote && params.result !== undefined) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: '--result requires --status.' })
      }
    })
)
