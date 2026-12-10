import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getEditorStickyScrollEntry(t: Translate = translate) {
  return {
    title: t('ideStickyScroll.title', 'Sticky scroll'),
    description: t(
      'ideStickyScroll.description',
      'Keep enclosing code headers visible at the top of the editor while scrolling.'
    ),
    keywords: translateSearchKeyword(
      'ideStickyScroll.keywords',
      'sticky scroll scope headers',
      undefined,
      t
    )
  }
}

export function EditorStickyScrollSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const entry = getEditorStickyScrollEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorStickyScroll} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorStickyScroll !== false}
        onChange={() =>
          updateSettings({ editorStickyScroll: settings.editorStickyScroll === false })
        }
      />
    </SearchableSetting>
  )
}
