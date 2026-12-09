import { InvalidArgumentError, type RpcContext } from '../core'
import { isAgentRpcCaller } from './rpc-caller-identity'

export function assertIntegrationCredentialCaller(
  context: Pick<RpcContext, 'caller' | 'orchestrationCaller'>,
  refusal: string
): void {
  const { caller } = context
  if (
    !caller ||
    (caller.kind === 'paired-device' &&
      (isAgentRpcCaller(caller) || context.orchestrationCaller !== undefined))
  ) {
    throw new InvalidArgumentError(refusal)
  }
}
