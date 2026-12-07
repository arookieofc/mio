import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getEditorUsageHintsEntry(t: Translate = translate) {
  return {
    title: t('ideUsageHints.title', 'Inline usages'),
    description: t(
      'ideUsageHints.description',
      'Show indexed usage counts beside visible declarations. Select one to search the workspace.'
    ),
    keywords: translateSearchKeyword(
      'ideUsageHints.keywords',
      'code vision lens usages reference counts navigation',
      undefined,
      t
    )
  }
}

export function EditorUsageHintsSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const entry = getEditorUsageHintsEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorUsageHints} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorUsageHints === true}
        onChange={() => updateSettings({ editorUsageHints: settings.editorUsageHints !== true })}
      />
    </SearchableSetting>
  )
}
