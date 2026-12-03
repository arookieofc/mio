import type { StateCreator } from 'zustand'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import type {
  MioCloudSignInProgress,
  MioProfileAuthStatus,
  MioProfileSummary,
  SwitchMioProfileResult,
  TransferMioProfileProjectArgs,
  TransferMioProfileProjectResult
} from '../../../../../shared/mio-profiles/mio-profiles'
import type { AppState } from '../../types'
import {
  createMioProfilesAuthActions,
  type MioProfilesAuthActions
} from './mio-profiles-auth-actions'

export type MioProfilesSlice = MioProfilesAuthActions & {
  mioProfiles: MioProfileSummary[]
  activeMioProfileId: string | null
  mioProfileAuthStatus: MioProfileAuthStatus | null
  mioProfileSignInProgress: MioCloudSignInProgress | null
  mioProfilesMultiProfileUi: boolean
  mioProfilesLoading: boolean
  mioProfileSwitching: boolean
  fetchMioProfiles: () => Promise<void>
  fetchMioProfileAuthStatus: () => Promise<MioProfileAuthStatus | null>
  createLocalMioProfile: (name?: string) => Promise<MioProfileSummary | null>
  switchMioProfile: (profileId: string) => Promise<SwitchMioProfileResult | null>
  transferMioProfileProject: (
    args: TransferMioProfileProjectArgs
  ) => Promise<TransferMioProfileProjectResult | null>
}

export const createMioProfilesSlice: StateCreator<AppState, [], [], MioProfilesSlice> = (
  set,
  get,
  api
) => ({
  mioProfiles: [],
  activeMioProfileId: null,
  mioProfileAuthStatus: null,
  mioProfileSignInProgress: null,
  mioProfilesMultiProfileUi: false,
  mioProfilesLoading: false,
  mioProfileSwitching: false,

  fetchMioProfiles: async () => {
    set({ mioProfilesLoading: true })
    try {
      const [state, authStatus] = await Promise.all([
        window.api.mioProfiles.list(),
        window.api.mioProfiles.authStatus()
      ])
      set({
        activeMioProfileId: state.activeProfileId,
        mioProfiles: state.profiles,
        mioProfilesMultiProfileUi: state.multiProfileUi,
        mioProfileAuthStatus: authStatus,
        mioProfilesLoading: false
      })
    } catch (err) {
      console.error('Failed to fetch Mio profiles:', err)
      set({ mioProfilesLoading: false })
    }
  },

  fetchMioProfileAuthStatus: async () => {
    try {
      const authStatus = await window.api.mioProfiles.authStatus()
      set({ mioProfileAuthStatus: authStatus })
      return authStatus
    } catch (err) {
      console.error('Failed to fetch Mio profile auth status:', err)
      return null
    }
  },

  createLocalMioProfile: async (name) => {
    try {
      const state = await window.api.mioProfiles.createLocal({ name })
      set({
        activeMioProfileId: state.activeProfileId,
        mioProfiles: state.profiles
      })
      void get().fetchMioProfileAuthStatus()
      return state.profile
    } catch (err) {
      console.error('Failed to create Mio profile:', err)
      toast.error(
        translate('auto.store.slices.mio.profiles.612f7f6861', 'Failed to create profile'),
        {
          description: err instanceof Error ? err.message : String(err)
        }
      )
      return null
    }
  },

  ...createMioProfilesAuthActions(set, get, api),

  switchMioProfile: async (profileId) => {
    if (!profileId || profileId === get().activeMioProfileId) {
      return { status: 'already-active' }
    }
    set({ mioProfileSwitching: true })
    try {
      const result = await window.api.mioProfiles.switchProfile({ profileId })
      if (result?.status !== 'relaunching') {
        // Only actual relaunch locks switcher; stale already-active answers must unlock it.
        set({ mioProfileSwitching: false })
      }
      return result
    } catch (err) {
      console.error('Failed to switch Mio profile:', err)
      set({ mioProfileSwitching: false })
      toast.error(
        translate('auto.store.slices.mio.profiles.7d4bc516ee', 'Failed to switch profile'),
        {
          description: err instanceof Error ? err.message : String(err)
        }
      )
      return null
    }
  },

  transferMioProfileProject: async (args) => {
    try {
      const result = await window.api.mioProfiles.transferProject(args)
      if (result.status === 'duplicate-target') {
        toast.error(
          translate(
            'auto.store.slices.mio.profiles.f518e89aa5',
            'Project already exists in that profile'
          )
        )
      }
      if (result.status === 'transferred' && result.willRelaunch) {
        set({ mioProfileSwitching: true })
      }
      return result
    } catch (err) {
      console.error('Failed to transfer Mio profile project:', err)
      toast.error(
        translate('auto.store.slices.mio.profiles.f03ae7f27b', 'Failed to transfer project'),
        {
          description: err instanceof Error ? err.message : String(err)
        }
      )
      return null
    }
  }
})
