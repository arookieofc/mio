import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { readInjectedAgentSessionId } from '../../shared/agent-session/lifecycle/launch/agent-session-caller-env'
import type { TaskDebugOperation } from '../../shared/rpc-contract/editor/task-debug'
import { getOptionalStringFlag } from '../arguments/flags'
import type { CommandHandler } from '../dispatch/dispatch'
import { readMioCliVersion } from '../cli-version'

const taskDebug: CommandHandler = async ({ client, flags }) => {
  const dispatchId = getOptionalStringFlag(flags, 'dispatch')
  if (!readInjectedAgentSessionId() || client.environmentSelector !== null) {
    throw new Error('Run the debugger MCP in the local worker chat that received the grant.')
  }

  const server = new McpServer({ name: 'mio-task-debug', version: readMioCliVersion() ?? '0.0.0' })
  async function call(operation: TaskDebugOperation) {
    try {
      const { result } = await client.call('orchestration.taskDebug', { dispatchId, operation })
      return { content: [{ type: 'text' as const, text: JSON.stringify(result ?? null) }] }
    } catch (error) {
      return {
        isError: true,
        content: [
          { type: 'text' as const, text: error instanceof Error ? error.message : String(error) }
        ]
      }
    }
  }

  const id = z.number().int().nonnegative()
  const withSession = { session: id }
  const withThread = { ...withSession, threadId: z.number().int() }
  server.registerTool(
    'xdebug_get_debugger_status',
    {
      description: 'List the live sessions in the OpenIDEA debugger delegated to this task.'
    },
    () => call({ command: 'status' })
  )
  server.registerTool(
    'xdebug_set_breakpoint',
    {
      description: 'Replace the line breakpoints for one file in the current workspace.',
      inputSchema: { path: z.string().min(1).max(32768), lines: z.array(id.min(1)).max(200) }
    },
    ({ path, lines }) =>
      call({
        command: 'set_breakpoints',
        path,
        breakpoints: lines.map((line) => ({ line, enabled: true }))
      })
  )
  server.registerTool(
    'xdebug_get_threads',
    {
      description: 'Read the threads in the live debug session.',
      inputSchema: withSession
    },
    (args) => call({ ...args, command: 'threads' })
  )
  server.registerTool(
    'xdebug_get_stack',
    {
      description: 'Read the call stack and frame IDs for a paused thread.',
      inputSchema: withThread
    },
    (args) => call({ ...args, command: 'stack_trace' })
  )
  server.registerTool(
    'xdebug_get_frame_scopes',
    {
      description: 'Read the scopes and their variable references in a paused frame.',
      inputSchema: { ...withSession, frameId: id }
    },
    (args) => call({ ...args, command: 'scopes' })
  )
  server.registerTool(
    'xdebug_get_frame_values',
    {
      description: 'Read variables by reference from a scope or expandable value.',
      inputSchema: { ...withSession, reference: id }
    },
    (args) => call({ ...args, command: 'variables' })
  )
  server.registerTool(
    'xdebug_control_session',
    {
      description:
        'Pause, resume or step the delegated debugger. Leave it paused for the engineer to take over.',
      inputSchema: {
        ...withThread,
        action: z.enum(['pause', 'resume', 'step_over', 'step_into', 'step_out'])
      }
    },
    ({ action, ...args }) => call({ ...args, command: action })
  )
  await server.connect(new StdioServerTransport())
}

export const MCP_TASK_DEBUG_HANDLERS: Record<string, CommandHandler> = {
  'mcp task-debug': taskDebug
}
