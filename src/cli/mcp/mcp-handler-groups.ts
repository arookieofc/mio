import type { HandlerGroup } from '../dispatch/handler-group-manifest'

// Split from handler-group-manifest.ts to keep it under the max-lines limit.
export const MCP_HANDLER_GROUPS: readonly HandlerGroup[] = [
  {
    name: 'mcp',
    keys: ['mcp connect'],
    load: async () => (await import('./mcp-connect.js')).MCP_HANDLERS
  },
  {
    name: 'mcp-exec',
    keys: ['mcp exec', 'mcp env'],
    load: async () => (await import('./mcp-exec.js')).MCP_EXEC_HANDLERS
  }
]
