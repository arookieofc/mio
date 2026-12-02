import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../../search/settings-search-keywords'

export const getMioAccountSettingsSearchEntries = createLocalizedCatalog(() => [
  {
    title: translate('auto.components.settings.mioAccount.account', 'Mio account'),
    description: translate(
      'auto.components.settings.mioAccount.searchDescription',
      'Sign in or out of the account used by Artifacts and Mio Relay.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordAccount', 'account'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordLogin', 'login'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordLogout', 'logout'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordSignIn', 'sign in'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordSignOut', 'sign out'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordRelay', 'relay'),
      ...translateSearchKeyword('auto.components.settings.mioAccount.keywordCloud', 'cloud')
    ]
  }
])
