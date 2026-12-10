import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { GENERAL_SETTING_ANCHORS } from '../general/general-setting-anchors'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { SearchableSetting } from '../section-layout/SearchableSetting'
import { SettingsSwitchRow } from '../form-controls/SettingsFormControls'

export function getEditorBreadcrumbsEntry(t: Translate = translate) {
  return {
    title: t('ideBreadcrumbs.title', 'Code breadcrumbs'),
    description: t(
      'ideBreadcrumbs.description',
      'Show the enclosing classes and functions below the source editor.'
    ),
    keywords: translateSearchKeyword(
      'ideBreadcrumbs.keywords',
      'code breadcrumbs outline symbols navigation',
      undefined,
      t
    )
  }
}

export function EditorBreadcrumbsSetting({
  settings,
  updateSettings
}: {
  settings: GlobalSettings
  updateSettings: (updates: Partial<GlobalSettings>) => void
}) {
  const entry = getEditorBreadcrumbsEntry(useTranslate())
  return (
    <SearchableSetting id={GENERAL_SETTING_ANCHORS.editorSymbolBreadcrumbs} {...entry}>
      <SettingsSwitchRow
        label={entry.title}
        description={entry.description}
        checked={settings.editorSymbolBreadcrumbs !== false}
        onChange={() =>
          updateSettings({ editorSymbolBreadcrumbs: settings.editorSymbolBreadcrumbs === false })
        }
      />
    </SearchableSetting>
  )
}
