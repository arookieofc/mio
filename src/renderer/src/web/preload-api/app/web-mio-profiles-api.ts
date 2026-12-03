import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import {
  DEFAULT_LOCAL_MIO_PROFILE_ID,
  createDefaultLocalMioProfile
} from '../../../../../shared/mio-profiles/mio-profiles'
import { noopUnsubscribe } from '../web-storage'

export function createWebMioProfilesApi(): Partial<PreloadApi> {
  const webMioProfileAuthStatus = () =>
    Promise.resolve({
      activeProfileId: DEFAULT_LOCAL_MIO_PROFILE_ID,
      configured: false,
      state: 'unconfigured' as const,
      persistence: 'none' as const,
      setupMessage: 'Mio Cloud sign-in is not available in the browser fallback.'
    })
  return {
    mioProfiles: {
      list: () =>
        Promise.resolve({
          activeProfileId: DEFAULT_LOCAL_MIO_PROFILE_ID,
          profiles: [createDefaultLocalMioProfile(0)],
          multiProfileUi: false
        }),
      authStatus: webMioProfileAuthStatus,
      onAuthStatusChanged: () => noopUnsubscribe,
      onSignInProgressChanged: () => noopUnsubscribe,
      createLocal: () =>
        Promise.resolve({
          activeProfileId: DEFAULT_LOCAL_MIO_PROFILE_ID,
          profiles: [createDefaultLocalMioProfile(0)],
          profile: createDefaultLocalMioProfile(0)
        }),
      createCloudLinked: async () => ({
        status: 'unconfigured',
        auth: await webMioProfileAuthStatus()
      }),
      switchProfile: () => Promise.resolve({ status: 'already-active' }),
      transferProject: (args) =>
        Promise.resolve({
          status: 'duplicate-target',
          sourceProfileId: args.sourceProfileId,
          targetProfileId: args.targetProfileId,
          sourceRepoId: args.repoId,
          duplicateRepoId: args.repoId
        }),
      findProjectProfiles: async () => ({ projects: [] }),
      connectCurrent: async () => ({
        status: 'unconfigured',
        auth: await webMioProfileAuthStatus()
      }),
      signInProgress: async () => null,
      cancelSignIn: async () => {},
      refreshAuth: async () => ({
        status: 'unconfigured',
        auth: await webMioProfileAuthStatus()
      }),
      signOutCurrent: async () => ({
        status: 'signed-out',
        auth: await webMioProfileAuthStatus(),
        activeProfileId: DEFAULT_LOCAL_MIO_PROFILE_ID,
        profiles: [createDefaultLocalMioProfile(0)]
      }),
      selectOrg: async () => ({
        status: 'unconfigured',
        auth: await webMioProfileAuthStatus()
      }),
      orgMembersList: async () => ({ status: 'unconfigured' }),
      orgMemberInvite: async () => ({ status: 'unconfigured' }),
      orgInviteRevoke: async () => ({ status: 'unconfigured' }),
      orgMemberChangeRole: async () => ({ status: 'unconfigured' }),
      orgMemberRemove: async () => ({ status: 'unconfigured' }),
      // The browser client opens no desktop console window; Settings links straight to the web console.
      openCloudConsole: async () => ({ status: 'unconfigured' })
    }
  }
}
