import type { PluginsApi } from '../../../../../shared/desktop-api/api/plugins/plugin-host-api'
import { isPluginContentSwitchedOff } from '../../../../../shared/plugins/plugin-system-settings'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { useAppStore } from '../../../store'
import { isTauriNativeHost } from '../../tauri-native-host'

function githubThemesEnabled(
  settings: GlobalSettings | null = useAppStore.getState().settings ?? window.api.settings.getSync()
): boolean {
  return !isPluginContentSwitchedOff(
    settings ?? undefined,
    'plugin:stablyai.orca-github-vscode-theme/github-dark-default'
  )
}

export function createWebPluginsApi(): Pick<
  PluginsApi,
  'getAutoUpdateState' | 'takeUpdateReviewNotices' | 'getInstallCounts'
> &
  Partial<Pick<PluginsApi, 'listThemes' | 'listTerminalThemes' | 'onChanged'>> {
  return {
    ...(isTauriNativeHost() && {
      listThemes: async () =>
        githubThemesEnabled() ? (await import('../../tauri-github-themes')).appThemes : [],
      listTerminalThemes: async () =>
        githubThemesEnabled() ? (await import('../../tauri-github-themes')).terminalThemes : [],
      onChanged: (listener) =>
        useAppStore.subscribe((state, previous) => {
          if (
            state.settings !== previous.settings &&
            githubThemesEnabled(state.settings) !== githubThemesEnabled(previous.settings)
          ) {
            listener({ contentPacksChanged: true })
          }
        })
    }),
    getAutoUpdateState: () => Promise.resolve({ updated: {}, needsReview: {} }),
    // Why empty: taking marks the host's notices told, which would hide them from its desktop app.
    takeUpdateReviewNotices: () => Promise.resolve([]),
    getInstallCounts: () => Promise.resolve({})
  }
}
