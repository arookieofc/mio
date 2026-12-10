import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const OpenIdeaDebugConnect = lazyZodSchema(() =>
  WorktreeSelector.extend({
    resume: z.object({ handle: z.uuid(), after: z.number().int().nonnegative() }).optional()
  })
)

export const OpenIdeaDebugRequest = lazyZodSchema(() => {
  const id = z.number().int().nonnegative()
  const session = z.object({ session: id })
  const thread = session.extend({ threadId: z.number().int() })
  const frame = session.extend({ frameId: id })
  const path = z.string().min(1).max(32768)
  const condition = z.string().max(32768).nullish()
  const breakpoint = z.object({ enabled: z.boolean(), condition, hitCondition: condition })
  const workspaceTasks = z.object({
    activeFile: path,
    before: z.string().min(1).max(4096).optional(),
    after: z.string().min(1).max(4096).optional()
  })
  const config = z.object({
    name: z.string().max(1024),
    adapter: z.enum(['debugpy', 'js-debug', 'codelldb', 'delve', 'lldb-dap', 'netcoredbg', 'rdbg']),
    request: z.enum(['launch', 'attach']),
    program: path.nullish(),
    args: z.array(z.string().max(32768)).max(1024),
    cwd: path.nullish(),
    env: z.record(z.string().max(256), z.string().max(32768)),
    extraJson: z.string().max(131072).nullish(),
    workspaceTasks: workspaceTasks.optional()
  })
  return WorktreeSelector.extend({
    handle: z.uuid(),
    operation: z.discriminatedUnion('command', [
      z.object({ command: z.literal('start'), config }),
      z.object({
        command: z.literal('prepare_tasks'),
        tasks: workspaceTasks,
        watchReadiness: z.literal(true).optional()
      }),
      z.object({ command: z.literal('release') }),
      z.object({
        command: z.literal('set_breakpoints'),
        path,
        breakpoints: z
          .array(breakpoint.extend({ line: id.min(1), logMessage: condition }))
          .max(4096)
      }),
      z.object({
        command: z.literal('set_function_breakpoints'),
        breakpoints: z.array(breakpoint.extend({ name: z.string().min(1).max(4096) })).max(4096)
      }),
      z.object({
        command: z.literal('set_exception_breakpoints'),
        choices: z.record(z.string(), z.boolean())
      }),
      z.object({ command: z.literal('breakpoint_states'), path }),
      z.object({ command: z.literal('exception_filters') }),
      session.extend({ command: z.enum(['stop', 'threads', 'capabilities']) }),
      thread.extend({
        command: z.enum([
          'stack_trace',
          'resume',
          'pause',
          'step_over',
          'step_into',
          'step_out',
          'force_step_over'
        ])
      }),
      thread.extend({ command: z.literal('run_to'), path, line: id.min(1), force: z.boolean() }),
      thread.extend({ command: z.literal('step_in_target'), targetId: id }),
      frame.extend({ command: z.enum(['scopes', 'step_in_targets']) }),
      frame.extend({ command: z.literal('restart_frame'), stopSequence: id.min(1) }),
      session.extend({ command: z.literal('variables'), reference: id }),
      session.extend({
        command: z.literal('data_breakpoint_info'),
        container: id,
        name: z.string().max(32768),
        frameId: id.nullish()
      }),
      session.extend({
        command: z.literal('set_session_data_breakpoints'),
        breakpoints: z
          .array(
            z.object({
              dataId: z.string().min(1).max(32768),
              accessType: z.enum(['read', 'write', 'readWrite']).nullable(),
              enabled: z.boolean()
            })
          )
          .max(1024)
      }),
      session.extend({
        command: z.literal('evaluate_in'),
        frameId: id.nullish(),
        expression: z.string().max(131072),
        context: z.enum(['repl', 'watch', 'hover', 'clipboard'])
      }),
      session.extend({
        command: z.literal('set_variable'),
        container: id,
        name: z.string().max(32768),
        value: z.string().max(131072),
        evaluateName: condition,
        frameId: id.nullish()
      }),
      session.extend({ command: z.literal('send_input'), text: z.string().max(131072) })
    ])
  })
})

export type OpenIdeaDebugOperation = z.infer<typeof OpenIdeaDebugRequest>['operation']
export type WorkspaceDebugPreset = Extract<
  OpenIdeaDebugOperation,
  { command: 'start' }
>['config'] & {
  id: string
  source: string
}

export const OpenIdeaDebugEventSchema = lazyZodSchema(() => {
  const threadId = z.number().int()
  const name = z.string()
  return z.object({
    session: z.number().int(),
    event: z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('started'),
        name,
        adapter: name,
        parent: z.number().int().nullish()
      }),
      z.object({ kind: z.literal('initialized') }),
      z.object({
        kind: z.literal('stopped'),
        threadId,
        reason: name,
        description: name.nullish(),
        allThreadsStopped: z.boolean()
      }),
      z.object({ kind: z.literal('continued'), threadId, allThreadsContinued: z.boolean() }),
      z.object({ kind: z.literal('output'), category: name, output: name }),
      z.object({ kind: z.literal('thread'), threadId, started: z.boolean() }),
      z.object({ kind: z.literal('programInput') }),
      z.object({ kind: z.literal('breakpointsChanged'), path: name }),
      z.object({ kind: z.literal('terminated') }),
      z.object({ kind: z.literal('exited'), code: z.number().int() }),
      z.object({ kind: z.literal('hotCodeReplace'), changeType: name, message: name })
    ])
  })
})
export const OpenIdeaDebugFrame = lazyZodSchema(() =>
  z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('ready'), handle: z.uuid() }),
    z.object({ kind: z.literal('closed'), message: z.string() }),
    z.object({
      kind: z.literal('event'),
      sequence: z.number().int().positive(),
      payload: OpenIdeaDebugEventSchema
    })
  ])
)
export type OpenIdeaDebugFrame = z.infer<typeof OpenIdeaDebugFrame>
export type OpenIdeaDebugEvent = z.infer<typeof OpenIdeaDebugEventSchema>
