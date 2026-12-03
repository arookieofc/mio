import { useAppStore } from '@/store'
import {
  isMioCloudTeamFeatureBlocked,
  type MioCloudTeamFeatureFlag
} from '../../../shared/mio-profiles/mio-cloud-team-policy'

export function useMioTeamFeatureBlocked(flag: MioCloudTeamFeatureFlag): boolean {
  return useAppStore((state) => isMioCloudTeamFeatureBlocked(state.mioProfileAuthStatus, flag))
}
