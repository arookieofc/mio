import type { MioCloudTeamPolicy } from './mio-cloud-team-policy'

export type MioCloudCapabilityFlags = Record<string, boolean>

export type MioCloudCapabilities = {
  flags: MioCloudCapabilityFlags
  refreshedAt: number
  teamPolicy?: MioCloudTeamPolicy
  /** The web console's https origin, as auth advertises it (its ticket URLs land there). */
  consoleOrigin?: string
}
