import type { OpenIdeaDebugOperation } from '../../../shared/rpc-contract/editor/openidea-debug'
import type { startOpenIdeaServer } from './openidea-server'
import { canonicalProjectPath } from './openidea-project-path'

type Server = ReturnType<typeof startOpenIdeaServer>
type BreakpointState = { line: number; verified: boolean; message?: string | null }
type StackFrame = { id: number; name: string; line: number; column: number; path?: string | null }
type StepTarget = {
  id: number
  label: string
  line?: number | null
  column?: number | null
  endColumn?: number | null
}

function oneBased(n: number | null | undefined) {
  return n == null ? n : n + 1
}

export async function startDebugAdapter(
  server: Server,
  root: string,
  config: Extract<OpenIdeaDebugOperation, { command: 'start' }>['config']
) {
  const program = config.program
    ? await canonicalProjectPath(root, config.program, config.adapter === 'delve')
    : null
  const cwd = config.cwd ? await canonicalProjectPath(root, config.cwd, true) : root
  return server.invoke<number>('debug_start', { config: { ...config, program, cwd } })
}

export async function runDebugCommand(
  server: Server,
  root: string,
  op: Exclude<OpenIdeaDebugOperation, { command: 'release' | 'prepare_tasks' | 'start' }>
) {
  const { command, ...args } = op
  switch (op.command) {
    case 'breakpoint_states':
    case 'set_breakpoints':
    case 'set_function_breakpoints': {
      const params =
        op.command === 'set_function_breakpoints'
          ? { breakpoints: op.breakpoints }
          : {
              path: await canonicalProjectPath(root, op.path),
              ...(op.command === 'set_breakpoints'
                ? { breakpoints: op.breakpoints.map((bp) => ({ ...bp, line: bp.line - 1 })) }
                : {})
            }
      const states = await server.invoke<BreakpointState[]>(`debug_${command}`, params)
      return states.map((bp) => ({ ...bp, line: bp.line + 1 }))
    }
    case 'run_to':
      return server.invoke('debug_run_to', {
        ...args,
        path: await canonicalProjectPath(root, op.path),
        line: op.line - 1
      })
    case 'step_over':
    case 'step_into':
    case 'step_out':
      return server.invoke('debug_step', {
        session: op.session,
        threadId: op.threadId,
        kind: op.command.slice('step_'.length)
      })
    case 'stack_trace': {
      const frames = await server.invoke<StackFrame[]>('debug_stack_trace', args)
      return frames.map((frame) => ({ ...frame, line: frame.line + 1, column: frame.column + 1 }))
    }
    case 'step_in_targets': {
      const targets = await server.invoke<StepTarget[]>('debug_step_in_targets', args)
      return targets.map((t) => ({
        ...t,
        line: oneBased(t.line),
        column: oneBased(t.column),
        endColumn: oneBased(t.endColumn)
      }))
    }
    case 'restart_frame':
      return server.invoke('debug_restart_frame', { session: op.session, frameId: op.frameId })
    case 'data_breakpoint_info':
    case 'set_session_data_breakpoints':
    case 'capabilities':
    case 'evaluate_in':
    case 'exception_filters':
    case 'force_step_over':
    case 'pause':
    case 'resume':
    case 'scopes':
    case 'send_input':
    case 'set_exception_breakpoints':
    case 'set_variable':
    case 'step_in_target':
    case 'stop':
    case 'threads':
    case 'variables':
      return server.invoke(`debug_${command}`, args)
  }
}
