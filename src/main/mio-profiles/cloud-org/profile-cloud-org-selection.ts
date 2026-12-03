import type { MioCloudAuthConfig } from '../cloud-auth/profile-cloud-auth-config'
import { MioCloudRequestError, selectMioCloudOrg } from '../cloud-auth/profile-cloud-client'
import { forceRefreshMioCloudSession } from '../cloud-session/profile-cloud-session-refresh'
import type { ActiveMioProfileState } from '../profile-index-store'
import type { MioProfileListState } from '../../../shared/mio-profiles/mio-profiles'
import {
  beginCloudSessionRelink,
  commitCloudSessionRelink,
  readCloudSession
} from '../cloud-session/profile-cloud-session-owner'

export async function selectCloudOrg(input: {
  config: MioCloudAuthConfig
  active: ActiveMioProfileState
  userDataPath: string
  orgId: string
}): Promise<MioProfileListState | null> {
  const profileId = input.active.profile.id
  const cloud = input.active.profile.cloud
  const stored = readCloudSession(profileId, input.userDataPath)
  if (!cloud || stored.status !== 'found') {
    return null
  }
  const ticket = beginCloudSessionRelink(profileId, input.userDataPath)
  let selected
  try {
    selected = await selectMioCloudOrg(input.config, stored.session, input.orgId)
  } catch (error) {
    if (!(error instanceof MioCloudRequestError) || error.statusCode !== 401) {
      throw error
    }
    const refreshed = await forceRefreshMioCloudSession(
      input.config,
      input.active,
      input.userDataPath,
      stored.session
    )
    if (refreshed.status !== 'found') {
      throw error
    }
    selected = await selectMioCloudOrg(input.config, refreshed.session, input.orgId)
  }
  if (
    selected.cloud.userId !== cloud.userId ||
    selected.cloud.cloudProfileId !== cloud.cloudProfileId ||
    selected.cloud.activeOrgId !== input.orgId
  ) {
    throw new Error('mio_cloud_org_selection_identity_mismatch')
  }
  const list = commitCloudSessionRelink(profileId, input.userDataPath, ticket, selected)
  if (!list) {
    throw new Error('stale_cloud_session_mutation')
  }
  return list
}
