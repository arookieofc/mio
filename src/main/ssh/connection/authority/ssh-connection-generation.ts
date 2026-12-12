import { getConnectionExecutionHostId } from '../../../../shared/execution-host/execution-host'

let sessionGenerationBase = 0
// Recreated target ids must exceed all prior generation tokens or delayed old-VM mutations pass the host fence; retain one O(1) floor.
let forgottenGenerationFloor = 0
const connectionGenerationByTarget = new Map<string, number>()

/** Permanent target removal makes its reconnect fence unreachable; release its key but keep its floor. */
export function forgetSshConnectionGeneration(targetId: string): void {
  const generation = connectionGenerationByTarget.get(targetId)
  if (generation !== undefined && generation > forgottenGenerationFloor) {
    forgottenGenerationFloor = generation
  }
  connectionGenerationByTarget.delete(targetId)
}

export function advanceSshConnectionGeneration(targetId: string): number {
  const next = Math.max(Date.now(), getSshConnectionGeneration(targetId) + 1)
  connectionGenerationByTarget.set(targetId, next)
  return next
}

export function getSshConnectionGeneration(targetId: string): number {
  return connectionGenerationByTarget.get(targetId) ?? sessionGenerationBase
}

export function assertSshMutationExpectation(
  connectionId: string | undefined,
  expectedTargetId: string | undefined,
  expectedGeneration: number | undefined,
  expectedExecutionHostId?: string
): void {
  const actualExecutionHostId = getConnectionExecutionHostId(connectionId)
  if (expectedExecutionHostId !== undefined && expectedExecutionHostId !== actualExecutionHostId) {
    throw new Error('Workspace host changed; refresh and try again')
  }
  const hasExpectation = expectedTargetId !== undefined || expectedGeneration !== undefined
  if (!connectionId) {
    if (hasExpectation) {
      throw new Error('SSH connection changed; refresh and try again')
    }
    return
  }
  if (
    expectedTargetId !== connectionId ||
    expectedGeneration === undefined ||
    expectedGeneration !== getSshConnectionGeneration(connectionId)
  ) {
    throw new Error('SSH connection changed; refresh and try again')
  }
}
