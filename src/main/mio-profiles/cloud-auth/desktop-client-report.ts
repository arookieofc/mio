import { hostname } from 'node:os'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import { getVersionChannel } from '../../../shared/updater/release-channel'
import type { MioCloudCapabilities } from '../../../shared/mio-profiles/mio-cloud-capabilities'
import { getDesktopReportingOrgIds } from '../../../shared/mio-profiles/mio-cloud-team-policy'
import type { MioCloudSessionIdentity } from '../cloud-session/profile-cloud-session-store'

export function collectAuthorizedDesktopReport(
  capabilities: MioCloudCapabilities,
  _identity: MioCloudSessionIdentity | undefined
): Record<string, string> | undefined {
  if (!getDesktopReportingOrgIds(capabilities).length || !hasAppEnvironment()) {
    return undefined
  }
  const version = getAppEnvironment().getVersion()
  const channel = getVersionChannel(version)
  const fields = [`v=${version}`, `os=${process.platform}-${process.arch}`]
  if (channel) {
    fields.push(`ch=${channel}`)
  }
  const label = hostname().slice(0, 256).toWellFormed()
  if (label) {
    fields.push(`label=${encodeURIComponent(label)}`)
  }
  return {
    'x-mio-client': fields.join('; '),
    'x-mio-app-version': version
  }
}
