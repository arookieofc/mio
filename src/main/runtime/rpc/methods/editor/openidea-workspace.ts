import { realpath } from 'node:fs/promises'
import { requireLocalRuntimeFileRoute } from '../../../files/file-target'
import { rpcCallerOperationKey } from '../../callers/rpc-caller-identity'
import type { RpcContext } from '../../core'

export async function resolveOpenIdeaWorkspace(ctx: RpcContext, worktree: string) {
  if (!ctx.caller) {
    throw new Error('IDE workspace owner unavailable')
  }
  const target = await ctx.runtime.resolveRuntimeFileTarget(worktree)
  requireLocalRuntimeFileRoute(target)
  return {
    caller: rpcCallerOperationKey(ctx.caller),
    worktreeId: target.worktree.id,
    root: await realpath(target.worktree.path)
  }
}
