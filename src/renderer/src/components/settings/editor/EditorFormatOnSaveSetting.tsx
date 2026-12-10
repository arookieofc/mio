import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getFormatOnSaveSearchEntry(t: Translate = translate) {
  return {
    title: t('settings.editorFormatOnSave.47b45a6179', 'Format on save'),
    description: t(
      'settings.editorFormatOnSave.description',
      'Format before manual saves and auto save. Use the project formatter command when configured, or the IDE formatter for trusted projects.'
    ),
    keywords: translateSearchKeyword(
      'settings.editorFormatOnSave.keywords',
      'formatter format on save prettier biome gofmt',
      undefined,
      t
    )
  }
}

type SaveActionSettingProps = {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}

function EditorFormatOnSaveSetting({
  settings,
  updateSettings
}: SaveActionSettingProps): React.JSX.Element {
  const t = useTranslate()
  const entry = getFormatOnSaveSearchEntry(t)
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.formatOnSave} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorFormatOnSave === true}
        onChange={() => updateSettings({ editorFormatOnSave: !settings.editorFormatOnSave })}
      />
    </SearchableSetting>
  )
}

export function getOrganizeImportsOnSaveSearchEntry(t: Translate = translate) {
  return {
    title: t('settings.editorOrganizeImportsOnSave.title', 'Organize imports on save'),
    description: t(
      'settings.editorOrganizeImportsOnSave.description',
      'Organize imports on manual saves and when Save before running is enabled. Requires a trusted project and a language provider.'
    ),
    keywords: translateSearchKeyword(
      'settings.editorOrganizeImportsOnSave.keywords',
      'organize optimize imports save language server',
      undefined,
      t
    )
  }
}

function EditorOrganizeImportsOnSaveSetting({
  settings,
  updateSettings
}: SaveActionSettingProps): React.JSX.Element {
  const entry = getOrganizeImportsOnSaveSearchEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.organizeImportsOnSave} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorOrganizeImportsOnSave === true}
        onChange={() =>
          updateSettings({ editorOrganizeImportsOnSave: !settings.editorOrganizeImportsOnSave })
        }
      />
    </SearchableSetting>
  )
}

export function EditorSourceSaveActionSettings(props: SaveActionSettingProps): React.JSX.Element {
  return (
    <>
      <EditorFormatOnSaveSetting {...props} />
      <EditorOrganizeImportsOnSaveSetting {...props} />
    </>
  )
}
