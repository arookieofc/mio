import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { runtimeExecutionOwner } from '../../../../../shared/execution-host/local-proxy-runtime-environment'

export const LOCAL_STRUCTURED_SESSION_OWNER = 'local-structured-session'

/** The desktop's internal transport ID is a legacy stamp for the local chat owner. */
export function normalizeStructuredChatHostId(hostId: ExecutionHostId): ExecutionHostId {
  const host = parseExecutionHostId(hostId)
  return host?.kind === 'runtime' ? runtimeExecutionOwner(host.environmentId) : hostId
}

/** The host a session-tabs mirror owner publishes for: this machine, or a paired environment. */
export function executionHostIdForSessionTabsOwner(owner: string): ExecutionHostId {
  return owner === LOCAL_STRUCTURED_SESSION_OWNER
    ? LOCAL_EXECUTION_HOST_ID
    : runtimeExecutionOwner(owner)
}
