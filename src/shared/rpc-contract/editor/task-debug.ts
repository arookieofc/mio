import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const TaskDebugControl = lazyZodSchema(() =>
  WorktreeSelector.extend({
    handle: z.uuid(),
    action: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('grant'), dispatchId: z.string().min(1).max(256) }),
      z.object({ kind: z.literal('takeover') }),
      z.object({ kind: z.literal('status') })
    ])
  })
)

export const TaskDebugCall = lazyZodSchema(() => {
  const id = z.number().int().nonnegative()
  const session = z.object({ session: id })
  const thread = session.extend({ threadId: z.number().int() })
  return z.object({
    dispatchId: z.string().min(1).max(256).optional(),
    operation: z.discriminatedUnion('command', [
      z.object({ command: z.literal('status') }),
      z.object({
        command: z.literal('set_breakpoints'),
        path: z.string().min(1).max(32768),
        breakpoints: z.array(z.object({ line: id.min(1), enabled: z.boolean() })).max(200)
      }),
      session.extend({ command: z.literal('threads') }),
      thread.extend({
        command: z.enum(['stack_trace', 'pause', 'resume', 'step_over', 'step_into', 'step_out'])
      }),
      session.extend({ command: z.literal('scopes'), frameId: id }),
      session.extend({ command: z.literal('variables'), reference: id })
    ])
  })
})

export type TaskDebugAction = z.infer<typeof TaskDebugControl>['action']
export type TaskDebugOperation = z.infer<typeof TaskDebugCall>['operation']
