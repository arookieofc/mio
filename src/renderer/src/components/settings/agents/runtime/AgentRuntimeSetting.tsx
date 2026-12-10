import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'

import {
  type GlobalWindowsRuntimeDefault,
  normalizeGlobalWindowsRuntimeDefault
} from '../../../../../../shared/execution-host/project-runtime-preference'
import { SettingsRow } from '../../form-controls/SettingsFormControls'
import { WindowsRuntimeDefaultControl } from '../../form-controls/WindowsRuntimeDefaultControl'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'

type AgentRuntimeSettingProps = {
  settings: Pick<GlobalSettings, 'localWindowsRuntimeDefault'>
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<unknown>
  refresh: () => Promise<unknown>
  wslSupportedPlatform?: boolean
  wslAvailable?: boolean
  wslDistros?: string[]
  wslCapabilitiesLoading?: boolean
}

const EMPTY_WSL_DISTROS: string[] = []
function getHostRuntimeLabel(): string {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Windows')
    ? 'Windows'
    : 'This device'
}

export function AgentRuntimeSetting({
  settings,
  updateSettings,
  refresh,
  wslSupportedPlatform = false,
  wslAvailable = false,
  wslDistros = EMPTY_WSL_DISTROS,
  wslCapabilitiesLoading = false
}: AgentRuntimeSettingProps): React.JSX.Element | null {
  const t = useTranslate()
  if (!wslSupportedPlatform) {
    return null
  }

  const runtimeDefault = normalizeGlobalWindowsRuntimeDefault(settings.localWindowsRuntimeDefault)
  const label = t('auto.components.settings.AgentRuntimeSetting.label', 'Agent runtime')
  const updateAgentRuntime = (runtime: GlobalWindowsRuntimeDefault): void => {
    void Promise.resolve(updateSettings({ localWindowsRuntimeDefault: runtime })).then(() =>
      refresh()
    )
  }

  return (
    <SettingsRow
      label={label}
      alignTop
      description={getDescription(runtimeDefault, wslAvailable, wslCapabilitiesLoading, t)}
      control={
        <WindowsRuntimeDefaultControl
          runtime={runtimeDefault}
          onChange={updateAgentRuntime}
          wslAvailable={wslAvailable}
          wslDistros={wslDistros}
          wslCapabilitiesLoading={wslCapabilitiesLoading}
          label={label}
          windowsLabel={getHostRuntimeLabel()}
          wslLabel={t('auto.components.settings.AgentRuntimeSetting.wsl', 'WSL')}
          selectDistroLabel={t(
            'auto.components.settings.AgentRuntimeSetting.selectDistro',
            'Select distro'
          )}
          distroPlaceholder={
            wslCapabilitiesLoading
              ? t('auto.components.settings.AgentRuntimeSetting.loadingWsl', 'Loading WSL')
              : undefined
          }
        />
      }
    />
  )
}

function getDescription(
  runtimeDefault: GlobalWindowsRuntimeDefault,
  wslAvailable: boolean,
  wslCapabilitiesLoading: boolean,
  t: Translate = translate
): string {
  if (runtimeDefault.kind === 'windows-host') {
    return t(
      'auto.components.settings.AgentRuntimeSetting.windowsDescription',
      'Detect and launch agents on Windows for projects that do not override their runtime.'
    )
  }
  if (!wslAvailable && !wslCapabilitiesLoading) {
    return t(
      'auto.components.settings.AgentRuntimeSetting.wslUnavailable',
      'WSL is not available on this machine.'
    )
  }
  if (!runtimeDefault.distro) {
    return t(
      'auto.components.settings.AgentRuntimeSetting.distroRequired',
      'Choose a WSL distro before projects can inherit WSL.'
    )
  }
  return t(
    'auto.components.settings.AgentRuntimeSetting.wslDescription',
    'Detect and launch agents in {{value0}} via WSL for projects that do not override their runtime.',
    { value0: runtimeDefault.distro }
  )
}
