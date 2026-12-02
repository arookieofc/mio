import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getEditorInlayHintsEntry(t: Translate = translate) {
  return {
    title: t('ideHints.title', 'Inlay hints'),
    description: t(
      'ideHints.description',
      'Show inferred types and parameter names from the language server beside your code.'
    ),
    keywords: translateSearchKeyword(
      'ideHints.keywords',
      'inlay hints types parameters language server',
      undefined,
      t
    )
  }
}

export function EditorInlayHintsSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const entry = getEditorInlayHintsEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorInlayHints} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorInlayHints !== false}
        onChange={() => updateSettings({ editorInlayHints: settings.editorInlayHints === false })}
      />
    </SearchableSetting>
  )
}
