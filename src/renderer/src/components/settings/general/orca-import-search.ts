import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getGeneralOrcaImportSearchEntries = createLocalizedCatalog(
  (): SettingsSearchEntry[] => [
    {
      title: translate('settings.orcaImport.title', 'Import from Orca'),
      description: translate(
        'settings.orcaImport.description',
        'Import settings, interface preferences, keyboard shortcuts, workspaces, and SSH hosts from an existing Orca installation.'
      ),
      keywords: [
        ...translateSearchKeyword('settings.orcaImport.keywords.orca', 'orca'),
        ...translateSearchKeyword('settings.orcaImport.keywords.import', 'import'),
        ...translateSearchKeyword('settings.orcaImport.keywords.migrate', 'migrate'),
        ...translateSearchKeyword('settings.orcaImport.keywords.settings', 'settings'),
        ...translateSearchKeyword('settings.orcaImport.keywords.workspaces', 'workspaces'),
        ...translateSearchKeyword('settings.orcaImport.keywords.shortcuts', 'shortcuts'),
        ...translateSearchKeyword('settings.orcaImport.keywords.ssh', 'ssh')
      ]
    }
  ]
)
