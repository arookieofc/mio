import { TaskDebugCall } from '../../../../../../shared/rpc-contract/editor/task-debug'
import { debugChannelForTask } from '../../../../../editor/openidea/task-debug-delegation'
import { defineOrchestrationMethod } from '../access/orchestration-method-access'

export const ORCHESTRATION_TASK_DEBUG_METHOD = defineOrchestrationMethod({
  name: 'orchestration.taskDebug',
  permission: 'workspace',
  access: { kind: 'localOnly', targets: { dispatchId: 'dispatch' } },
  params: TaskDebugCall,
  handler: ({ dispatchId, operation }, ctx) => {
    const caller = ctx.orchestrationCaller
    if (ctx.plugin || ctx.caller?.kind !== 'local-cli' || !caller || caller.kind === 'peer') {
      throw new Error('A local structured worker must call the task debugger.')
    }
    const db = ctx.runtime.getOrchestrationDb()
    const activeId =
      dispatchId ?? db.getActiveDispatchForIdentity(caller.address, caller.paneKey ?? undefined)?.id
    if (!activeId) {
      throw new Error('No live task owns this worker.')
    }
    return debugChannelForTask(activeId).delegation.run(
      activeId,
      (grant) => {
        if (caller.mioSessionId !== grant.sessionId || caller.workspaceId !== grant.workspaceId) {
          throw new Error('This worker does not own the debugger grant.')
        }
      },
      operation
    )
  }
})
