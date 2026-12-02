import { acquireOpenIdeaProject } from '../../../../editor/openidea/openidea-project'
import { WorktreeSelector } from '../../../../../shared/rpc-contract/filesystem/files-target-params'
import { randomUUID } from 'node:crypto'
import { realpath } from 'node:fs/promises'
import {
  OpenIdeaDebugConnect,
  OpenIdeaDebugRequest
} from '../../../../../shared/rpc-contract/editor/openidea-debug'
import { OpenIdeaDebugChannel } from '../../../../editor/openidea/openidea-debug-channel'
import { configuredOpenIdeaServer } from '../../../../editor/openidea/openidea-server'
import { requireLocalRuntimeFileRoute } from '../../../files/file-target'
import { rpcCallerOperationKey } from '../../callers/rpc-caller-identity'
import { defineMethod, defineStreamingMethod, type RpcContext } from '../../core'
import { bindStructuredAgentSessionStream } from '../structured-sessions/subscriptions/structured-agent-session-status-stream'

async function debugOwner(ctx: RpcContext, worktree: string) {
  if (!ctx.caller) {
    throw new Error('Debug session owner unavailable')
  }
  const target = await ctx.runtime.resolveRuntimeFileTarget(worktree)
  requireLocalRuntimeFileRoute(target)
  return {
    caller: rpcCallerOperationKey(ctx.caller),
    worktreeId: target.worktree.id,
    root: await realpath(target.worktree.path)
  }
}
export const OPENIDEA_DEBUG_METHODS = [
  defineMethod({
    name: 'editor.debugProcesses',
    permission: 'host-admin',
    params: WorktreeSelector,
    handler: async ({ worktree }, ctx) => {
      const binary = configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('OpenIDEA server is not configured')
      }
      const owner = await debugOwner(ctx, worktree)
      const held = await acquireOpenIdeaProject(binary, owner.root, owner.caller)
      try {
        return await held.server.invoke('debug_attachable_processes', {})
      } finally {
        held.release()
      }
    }
  }),
  defineStreamingMethod({
    name: 'editor.debugConnect',
    permission: 'workspace',
    params: OpenIdeaDebugConnect,
    handler: async ({ worktree, resume }, ctx, emit) => {
      const binary = configuredOpenIdeaServer()
      if (!binary) {
        throw new Error('OpenIDEA server is not configured')
      }
      let detach = (): void => {}
      const stream = bindStructuredAgentSessionStream(ctx, `editor-debug:${randomUUID()}`, () =>
        detach()
      )
      try {
        const owner = await debugOwner(ctx, worktree)
        if (stream.isClosed()) {
          return
        }
        const channel = resume
          ? OpenIdeaDebugChannel.find(resume.handle, owner)
          : await OpenIdeaDebugChannel.open(binary, owner)
        if (stream.isClosed()) {
          if (!resume) {
            await channel.close()
          }
          return
        }
        detach = channel.subscribe((frame) => {
          emit(frame)
          if (frame.kind === 'closed') {
            stream.close()
          }
        }, resume?.after ?? 0)
        if (stream.isClosed()) {
          detach()
        }
      } catch (error) {
        stream.close()
        throw error
      }
    }
  }),
  defineMethod({
    name: 'editor.debugCommand',
    permission: 'workspace',
    params: OpenIdeaDebugRequest,
    handler: async ({ worktree, handle, operation }, ctx) =>
      OpenIdeaDebugChannel.find(handle, await debugOwner(ctx, worktree)).run(operation)
  })
]
