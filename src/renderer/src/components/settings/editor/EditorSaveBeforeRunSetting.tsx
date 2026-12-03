import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getEditorSaveBeforeRunEntry(t: Translate = translate) {
  return {
    title: t('saveBeforeRun.title', 'Save before running'),
    description: t(
      'saveBeforeRun.description',
      'Save edited files in this workspace before starting a run, test, or debug launch.'
    ),
    keywords: translateSearchKeyword(
      'saveBeforeRun.keywords',
      'save run test debug build F5',
      undefined,
      t
    )
  }
}

export function EditorSaveBeforeRunSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const entry = getEditorSaveBeforeRunEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorSaveBeforeRun} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorSaveBeforeRun === true}
        onChange={() =>
          updateSettings({ editorSaveBeforeRun: settings.editorSaveBeforeRun !== true })
        }
      />
    </SearchableSetting>
  )
}
