import { getActiveDispatchForTask } from '../../../orchestration/db/dispatch-context/task-dispatch-reconciliation'
import { TaskDebugControl } from '../../../../../shared/rpc-contract/editor/task-debug'
import { OpenIdeaDebugChannel } from '../../../../editor/openidea/openidea-debug-channel'
import { defineMethod } from '../../core'
import { resolveOpenIdeaWorkspace } from './openidea-workspace'

export const TASK_DEBUG_CONTROL_METHOD = defineMethod({
  name: 'editor.taskDebugControl',
  permission: 'host-admin',
  params: TaskDebugControl,
  handler: async ({ worktree, handle, action }, ctx) => {
    if (
      ctx.plugin ||
      (ctx.caller?.kind !== 'desktop' &&
        (ctx.caller?.kind !== 'paired-device' || ctx.caller.agent || ctx.clientKind === 'mobile'))
    ) {
      throw new Error('Only the engineer who owns the debug session can change its delegation.')
    }

    const owner = await resolveOpenIdeaWorkspace(ctx, worktree)
    const channel = OpenIdeaDebugChannel.find(handle, owner)
    if (action.kind === 'takeover') {
      await channel.delegation.takeover()
    } else if (action.kind === 'grant') {
      const db = ctx.runtime.getOrchestrationDb()
      const { dispatchId } = action
      const original = db.getDispatchContextById(dispatchId)
      const sessionId = original?.assignee_mio_session_id
      if (!original || !sessionId) {
        throw new Error('This task needs a local structured worker session.')
      }
      channel.grantTaskControl({
        dispatchId,
        sessionId,
        workspaceId: owner.worktreeId,
        validateLive: () => {
          const dispatch = db.getDispatchContextById(dispatchId)
          const worker = db.getWorkerDispatch(dispatchId)
          if (
            !dispatch ||
            dispatch.status !== 'dispatched' ||
            dispatch.assignee_mio_session_id !== sessionId ||
            dispatch.capability_revoked_at !== null ||
            dispatch.consumer_generation !== original.consumer_generation ||
            getActiveDispatchForTask(db, dispatch.task_id)?.id !== dispatchId ||
            worker?.state !== 'ready' ||
            worker.worktree_id !== owner.worktreeId ||
            db.getFederatedDispatch(dispatchId)
          ) {
            throw new Error('The task no longer owns this worker attempt in the debug workspace.')
          }
        }
      })
    }
    return { dispatchId: channel.delegation.dispatchId }
  }
})
