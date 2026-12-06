import type { MioSessionId } from '../../../shared/agent-session/identity/mio-session-address'
import type { TaskDebugOperation } from '../../../shared/rpc-contract/editor/task-debug'
import type { OpenIdeaDebugOperation } from '../../../shared/rpc-contract/editor/openidea-debug'
import type { OpenIdeaDebugChannel } from './openidea-debug-channel'

export type DebugDelegation = {
  dispatchId: string
  sessionId: MioSessionId
  workspaceId: string
  validateLive: () => void
}
const delegatedChannels = new Map<string, OpenIdeaDebugChannel>()

export function debugChannelForTask(dispatchId: string): OpenIdeaDebugChannel {
  const channel = delegatedChannels.get(dispatchId)
  if (!channel) {
    throw new Error('The engineer has not delegated the debugger to this task.')
  }
  return channel
}

const humanInspection = new Set<OpenIdeaDebugOperation['command']>([
  'breakpoint_states',
  'exception_filters',
  'threads',
  'capabilities',
  'stack_trace',
  'scopes',
  'variables',
  'step_in_targets',
  'data_breakpoint_info'
])

export class TaskDebugDelegation {
  private grant?: DebugDelegation
  private takingOver?: Promise<void>
  private busy?: Promise<unknown>

  constructor(private readonly channel: OpenIdeaDebugChannel) {}

  get dispatchId(): string | null {
    return this.grant?.dispatchId ?? null
  }

  allow(grant: DebugDelegation): void {
    grant.validateLive()
    if (this.takingOver || (this.grant && this.grant.dispatchId !== grant.dispatchId)) {
      throw new Error('Take over the debugger before assigning it to another task.')
    }
    const current = delegatedChannels.get(grant.dispatchId)
    if (current && current !== this.channel) {
      throw new Error('This task already controls another debugger.')
    }
    this.grant = grant
    delegatedChannels.set(grant.dispatchId, this.channel)
  }

  assertHumanOperation(command: OpenIdeaDebugOperation['command']): void {
    if ((this.grant || this.takingOver) && !humanInspection.has(command)) {
      throw new Error('Take over the debugger before changing its state.')
    }
  }

  run(
    dispatchId: string,
    verifyCaller: (grant: DebugDelegation) => void,
    operation: TaskDebugOperation
  ): Promise<unknown> {
    const grant = this.grant
    if (!grant || grant.dispatchId !== dispatchId || this.busy) {
      throw new Error('The task does not have an available debugger grant.')
    }
    verifyCaller(grant)
    grant.validateLive()
    const request = this.channel.runTaskOperation(operation)
    this.busy = request
    return request.finally(() => {
      if (this.busy === request) {
        this.busy = undefined
      }
    })
  }

  takeover(): Promise<void> {
    const grant = this.grant
    if (grant) {
      this.grant = undefined
      delegatedChannels.delete(grant.dispatchId)
    }
    if (!this.takingOver && this.busy) {
      this.takingOver = this.busy
        .then(
          () => {},
          () => {}
        )
        .finally(() => {
          this.takingOver = undefined
        })
    }
    return this.takingOver ?? Promise.resolve()
  }
}
