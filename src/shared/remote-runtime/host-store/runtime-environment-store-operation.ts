import { submitEnvironmentStoreCommand } from './runtime-environment-store-worker-client'
import type {
  EnvironmentStoreOperations,
  EnvironmentStoreSuccess
} from './runtime-environment-store-worker-protocol'

function matchesEnvironmentStoreOperation<Operation extends keyof EnvironmentStoreOperations>(
  reply: EnvironmentStoreSuccess,
  operation: Operation
): reply is EnvironmentStoreSuccess & {
  operation: Operation
  value: ReturnType<EnvironmentStoreOperations[Operation]>
} {
  return reply.operation === operation
}

export function environmentStoreOperation<Operation extends keyof EnvironmentStoreOperations>(
  operation: Operation
): (
  ...args: Parameters<EnvironmentStoreOperations[Operation]>
) => Promise<ReturnType<EnvironmentStoreOperations[Operation]>> {
  return async (...args): Promise<ReturnType<EnvironmentStoreOperations[Operation]>> => {
    const reply = await submitEnvironmentStoreCommand({
      operation,
      args
    })
    if (!matchesEnvironmentStoreOperation(reply, operation)) {
      throw new Error('Unexpected environment store response')
    }
    return reply.value
  }
}
