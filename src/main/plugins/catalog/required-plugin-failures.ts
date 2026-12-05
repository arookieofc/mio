import type { MioCloudSessionIdentity } from '../../mio-profiles/cloud-session/profile-cloud-session-store'

export function takeRequiredPluginFailures(): { pluginKeys: readonly string[]; notify: boolean } {
  return { pluginKeys: [], notify: false }
}

export function getRequiredPluginFailureHeader(
  _identity: MioCloudSessionIdentity | undefined
): string | undefined {
  return undefined
}
