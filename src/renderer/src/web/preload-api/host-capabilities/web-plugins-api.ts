import type { PluginsApi } from '../../../../../shared/desktop-api/api/plugins/plugin-host-api'
import { isPluginContentSwitchedOff } from '../../../../../shared/plugins/plugin-system-settings'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import type { useAppStore } from '../../../store'
import { isTauriNativeHost } from '../../tauri-native-host'

type AppStoreModule = {
  useAppStore: typeof useAppStore
}

let appStoreModulePromise: Promise<AppStoreModule> | null = null

function loadAppStore(): Promise<AppStoreModule> {
  appStoreModulePromise ??= import('../../../store')
  return appStoreModulePromise
}

function githubThemesEnabled(settings: GlobalSettings | null | undefined): boolean {
  return !isPluginContentSwitchedOff(
    settings ?? undefined,
    'plugin:stablyai.mio-github-vscode-theme/github-dark-default'
  )
}

async function areGithubThemesEnabled(): Promise<boolean> {
  const { useAppStore } = await loadAppStore()
  return githubThemesEnabled(useAppStore.getState().settings ?? window.api.settings.getSync())
}

export function createWebPluginsApi(): Pick<
  PluginsApi,
  'getAutoUpdateState' | 'takeUpdateReviewNotices' | 'getInstallCounts'
> &
  Partial<Pick<PluginsApi, 'listThemes' | 'listTerminalThemes' | 'onChanged'>> {
  return {
    ...(isTauriNativeHost() && {
      listThemes: async () =>
        (await areGithubThemesEnabled())
          ? (await import('../../tauri-github-themes')).appThemes
          : [],
      listTerminalThemes: async () =>
        (await areGithubThemesEnabled())
          ? (await import('../../tauri-github-themes')).terminalThemes
          : [],
      onChanged: (listener) => {
        let disposed = false
        let unsubscribeStore: (() => void) | null = null
        void loadAppStore()
          .then(({ useAppStore }) => {
            if (disposed) {
              return
            }
            unsubscribeStore = useAppStore.subscribe((state, previous) => {
              if (
                state.settings !== previous.settings &&
                githubThemesEnabled(state.settings) !== githubThemesEnabled(previous.settings)
              ) {
                listener({ contentPacksChanged: true })
              }
            })
          })
          .catch(() => {})
        return () => {
          disposed = true
          unsubscribeStore?.()
          unsubscribeStore = null
        }
      }
    }),
    getAutoUpdateState: () => Promise.resolve({ updated: {}, needsReview: {} }),
    // Why empty: taking marks the host's notices told, which would hide them from its desktop app.
    takeUpdateReviewNotices: () => Promise.resolve([]),
    getInstallCounts: () => Promise.resolve({})
  }
}
