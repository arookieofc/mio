import { notifyDirectFiles } from './direct-ssh-file-events'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { win32 } from 'node:path'
import { z } from 'zod'
import { botToolRelay } from '../../bots/tool-relay/bot-tool-relay'
import type { SessionMcpTools } from '../../mcp-servers/session-mcp-tools'
import { signInEndpoint } from '../targets/ssh-target-identity'
import { getSshTargetRegistryStore } from '../targets/ssh-target-registry'
import { directConnection, remotePaths, runDirectCommand } from './direct-ssh-workspace'
import { directFilesystem, readDirectFile } from './direct-ssh-files'

const requestSchema = lazyZodSchema(() =>
  z.object({
    jsonrpc: z.literal('2.0'),
    id: z.union([z.string(), z.number()]).optional(),
    method: z.string(),
    params: z
      .object({
        protocolVersion: z.string().optional(),
        name: z.string().optional(),
        arguments: z.record(z.string(), z.string()).optional()
      })
      .optional()
  })
)

function workspaceTools(shell: string) {
  const string = { type: 'string' }
  return [
    {
      name: 'exec',
      description: `Execute a ${shell} command in the remote SSH project root. Use for project search, Git, builds and tests. Use the agent's built-in shell for local commands.`,
      inputSchema: {
        type: 'object',
        properties: { command: string },
        required: ['command'],
        additionalProperties: false
      }
    },
    {
      name: 'read',
      description: 'Read a UTF-8 file relative to the SSH project root.',
      inputSchema: {
        type: 'object',
        properties: { path: string },
        required: ['path'],
        additionalProperties: false
      },
      annotations: { readOnlyHint: true }
    },
    {
      name: 'write',
      description: 'Create or replace a UTF-8 file relative to the SSH project root.',
      inputSchema: {
        type: 'object',
        properties: { path: string, content: string },
        required: ['path', 'content'],
        additionalProperties: false
      }
    }
  ]
}

export async function directChatTools(
  agent: string,
  { id, root }: { id: string; root: string },
  localTools: SessionMcpTools,
  current: () => boolean
) {
  const initial = directConnection(id)
  const target = initial.getTarget()
  const endpoint = signInEndpoint(target)
  const fingerprint = initial.getHostKeyFingerprint()
  const paths = remotePaths(root)
  const tools = workspaceTools(paths === win32 ? 'PowerShell' : 'POSIX shell')
  async function run(name: string, args: Record<string, string>, signal: AbortSignal) {
    signal.throwIfAborted()
    if (!current()) {
      throw new Error('This chat no longer owns the SSH workspace.')
    }
    // A tool grant follows the registered host across reconnects, never an edited destination.
    const registered = getSshTargetRegistryStore()?.getTarget(id)
    const connection = directConnection(id)
    const connected = connection.getTarget()
    if (
      !registered ||
      registered.generation !== target.generation ||
      connected.generation !== target.generation ||
      signInEndpoint(registered) !== endpoint ||
      signInEndpoint(connected) !== endpoint ||
      connection.getHostKeyFingerprint() !== fingerprint
    ) {
      throw new Error('The SSH host or account for this chat has changed.')
    }
    if (name === 'exec' && args.command) {
      let stderr = ''
      const stdout = await runDirectCommand(id, root, args.command, {
        timeoutMs: 300_000,
        signal,
        onStderr: (data) => {
          stderr += data
        }
      })
      notifyDirectFiles(id, root)
      return stdout + stderr
    }
    if (!args.path || paths.isAbsolute(args.path) || args.path.includes('\0')) {
      throw new Error('Expected a relative SSH file path')
    }
    const path = paths.join(root, args.path)
    if (name === 'read') {
      return (await readDirectFile(id, root, path, 1024 * 1024)).toString('utf8')
    }
    if (name === 'write' && typeof args.content === 'string') {
      await directFilesystem(id, root).writeFile(path, args.content)
      return 'Saved'
    }
    throw new Error('Invalid SSH tool or arguments')
  }
  const grant = await botToolRelay.sshTools.grant(async (body, signal) => {
    const request = requestSchema.safeParse(JSON.parse(body.toString('utf8')))
    if (!request.success) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } }
    }
    const { id: requestId, method, params } = request.data
    if (requestId === undefined) {
      return undefined
    }
    const reply = { jsonrpc: '2.0', id: requestId }
    switch (method) {
      case 'initialize':
        return {
          ...reply,
          result: {
            protocolVersion: params?.protocolVersion ?? '2025-03-26',
            capabilities: { tools: {} },
            serverInfo: { name: 'mio_ssh', version: '1.0.0' }
          }
        }
      case 'ping':
        return { ...reply, result: {} }
      case 'tools/list':
        return { ...reply, result: { tools } }
      case 'tools/call': {
        try {
          const text = await run(params?.name ?? '', params?.arguments ?? {}, signal)
          return { ...reply, result: { content: [{ type: 'text', text }] } }
        } catch (error) {
          return {
            ...reply,
            result: {
              isError: true,
              content: [
                {
                  type: 'text',
                  text: error instanceof Error ? error.message : 'SSH operation failed'
                }
              ]
            }
          }
        }
      }
      default:
        return { ...reply, error: { code: -32601, message: 'Method not found' } }
    }
  })
  return localTools.withSsh(agent, grant.url, grant.token)
}
