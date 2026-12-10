import type { AppState } from '@/store/types'
import {
  isMioCloudTeamFeatureBlocked,
  MIO_CLOUD_TEAM_POLICY_FLAGS
} from '../../../shared/mio-profiles/mio-cloud-team-policy'

export function selectBotsEnabled(
  state: Pick<AppState, 'settings' | 'mioProfileAuthStatus'>
): boolean {
  return (
    state.settings?.botsEnabled !== false &&
    !isMioCloudTeamFeatureBlocked(state.mioProfileAuthStatus, MIO_CLOUD_TEAM_POLICY_FLAGS.bots)
  )
}
