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
