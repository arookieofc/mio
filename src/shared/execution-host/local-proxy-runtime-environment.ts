import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from './execution-host'

let localProxyRuntimeEnvironmentId: string | undefined

/** Records Tauri's internal local miod proxy id so host registries fold it into This computer. */
export function setLocalProxyRuntimeEnvironmentId(environmentId: string | undefined): void {
  localProxyRuntimeEnvironmentId = environmentId?.trim() || undefined
}

export function getLocalProxyRuntimeEnvironmentId(): string | undefined {
  return localProxyRuntimeEnvironmentId
}

export function isLocalProxyRuntimeEnvironmentId(
  environmentId: string | null | undefined
): boolean {
  return Boolean(localProxyRuntimeEnvironmentId && environmentId === localProxyRuntimeEnvironmentId)
}

export function isLocalProxyExecutionHostId(hostId: string | null | undefined): boolean {
  const parsed = parseExecutionHostId(hostId)
  return parsed?.kind === 'runtime' && isLocalProxyRuntimeEnvironmentId(parsed.environmentId)
}

export function runtimeExecutionOwner(environmentId: string): ExecutionHostId {
  return isLocalProxyRuntimeEnvironmentId(environmentId)
    ? LOCAL_EXECUTION_HOST_ID
    : toRuntimeExecutionHostId(environmentId)
}

export function isSameOrLocalProxyExecutionHost(
  left: ExecutionHostId | null | undefined,
  right: ExecutionHostId | null | undefined
): boolean {
  if (!left || !right) {
    return false
  }
  if (left === right) {
    return true
  }
  return (
    (left === LOCAL_EXECUTION_HOST_ID && isLocalProxyExecutionHostId(right)) ||
    (right === LOCAL_EXECUTION_HOST_ID && isLocalProxyExecutionHostId(left))
  )
}
