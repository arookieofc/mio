import type { GlobalSettings } from '../../../../../../shared/settings/global-settings-types'
import type { GlobalWindowsRuntimeDefault } from '../../../../../../shared/execution-host/project-runtime-preference'
import { normalizeGlobalWindowsRuntimeDefault } from '../../../../../../shared/execution-host/project-runtime-preference'
import { SettingsRow } from '../../form-controls/SettingsFormControls'
import { WindowsRuntimeDefaultControl } from '../../form-controls/WindowsRuntimeDefaultControl'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'

type DefaultWindowsProjectRuntimeSettingProps = {
  settings: Pick<GlobalSettings, 'localWindowsRuntimeDefault'>
  updateSettings: (updates: Partial<GlobalSettings>) => void | Promise<unknown>
  wslSupportedPlatform: boolean
  wslAvailable: boolean
  wslDistros: string[]
  wslCapabilitiesLoading: boolean
}

export function DefaultWindowsProjectRuntimeSetting({
  settings,
  updateSettings,
  wslSupportedPlatform,
  wslAvailable,
  wslDistros,
  wslCapabilitiesLoading
}: DefaultWindowsProjectRuntimeSettingProps): React.JSX.Element | null {
  const t = useTranslate()
  if (!wslSupportedPlatform) {
    return null
  }

  const defaultRuntime = normalizeGlobalWindowsRuntimeDefault(settings.localWindowsRuntimeDefault)
  const label = t(
    'auto.components.settings.DefaultWindowsProjectRuntimeSetting.defaultRuntime',
    'Default project runtime'
  )

  return (
    <section className="space-y-3">
      <SettingsRow
        label={label}
        alignTop
        description={getDefaultRuntimeDescription(
          defaultRuntime,
          wslAvailable,
          wslCapabilitiesLoading,
          t
        )}
        control={
          <WindowsRuntimeDefaultControl
            runtime={defaultRuntime}
            onChange={(runtime) => void updateSettings({ localWindowsRuntimeDefault: runtime })}
            wslAvailable={wslAvailable}
            wslDistros={wslDistros}
            wslCapabilitiesLoading={wslCapabilitiesLoading}
            label={label}
            windowsLabel={t(
              'auto.components.settings.DefaultWindowsProjectRuntimeSetting.windows',
              'Windows'
            )}
            wslLabel={t('auto.components.settings.DefaultWindowsProjectRuntimeSetting.wsl', 'WSL')}
            selectDistroLabel={t(
              'auto.components.settings.DefaultWindowsProjectRuntimeSetting.selectDistro',
              'Select distro'
            )}
          />
        }
      />
    </section>
  )
}

function getDefaultRuntimeDescription(
  defaultRuntime: GlobalWindowsRuntimeDefault,
  wslAvailable: boolean,
  wslCapabilitiesLoading: boolean,
  t: Translate = translate
): string {
  if (defaultRuntime.kind === 'windows-host') {
    return t(
      'auto.components.settings.DefaultWindowsProjectRuntimeSetting.windowsDescription',
      'Projects inherit Windows unless a project overrides it.'
    )
  }
  if (!wslAvailable && !wslCapabilitiesLoading) {
    return t(
      'auto.components.settings.DefaultWindowsProjectRuntimeSetting.wslUnavailable',
      'WSL is not available. Projects that inherit WSL will need repair.'
    )
  }
  if (!defaultRuntime.distro) {
    return t(
      'auto.components.settings.DefaultWindowsProjectRuntimeSetting.distroRequired',
      'Choose a WSL distro before projects can inherit WSL.'
    )
  }
  return t(
    'auto.components.settings.DefaultWindowsProjectRuntimeSetting.wslDescription',
    'Projects inherit {{value0}} via WSL unless a project overrides it.',
    { value0: defaultRuntime.distro }
  )
}
