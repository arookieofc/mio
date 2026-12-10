import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'

export function getEditorPostfixTemplatesEntry(t: Translate = translate) {
  return {
    title: t('idePostfix.section', 'Postfix templates'),
    description: t(
      'idePostfix.description',
      'Offer templates that transform the expression before a dot, such as .if or .not.'
    ),
    keywords: translateSearchKeyword(
      'idePostfix.keywords',
      'postfix templates expression snippets completion',
      undefined,
      t
    )
  }
}

export function EditorPostfixTemplatesSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const t = useTranslate()
  const entry = getEditorPostfixTemplatesEntry(t)
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorPostfixTemplates} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorPostfixTemplatesEnabled !== false}
        onChange={() =>
          updateSettings({
            editorPostfixTemplatesEnabled: settings.editorPostfixTemplatesEnabled === false
          })
        }
      />
    </SearchableSetting>
  )
}
