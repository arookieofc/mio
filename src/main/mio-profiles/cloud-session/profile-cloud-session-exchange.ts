import type {
  MioCloudCapabilities,
  MioCloudOrgSummary,
  MioProfileCloudSummary
} from '../../../shared/mio-profiles/mio-profiles'

export type MioCloudSessionExchangeResponse = {
  accessToken: string
  refreshToken: string
  expiresAt: number
  cloud: MioProfileCloudSummary
  organizations?: MioCloudOrgSummary[]
  capabilities: MioCloudCapabilities
}
