import type { SettingsSearchEntry } from '../search/settings-search'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { searchKeywordTranslator } from '../search/settings-search-keywords'

export function getMagpiePaneSearchEntries(t: Translate = translate): SettingsSearchEntry[] {
  const keyword = searchKeywordTranslator(t)
  return [
    {
      title: t('settings.magpie.title', 'Magpie Gateway'),
      description: t(
        'settings.magpie.description',
        'Inspect local Magpie gateway status, models, quotas, usage, and web control plane.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.magpie', 'magpie'),
        ...keyword('settings.magpie.search.gateway', 'gateway'),
        ...keyword('settings.magpie.search.router', 'model router'),
        ...keyword('settings.magpie.search.quotas', 'quotas'),
        ...keyword('settings.magpie.search.usage', 'usage'),
        ...keyword('settings.magpie.search.models', 'models')
      ]
    },
    {
      title: t('settings.magpie.web.title', 'Web Control Plane'),
      description: t(
        'settings.magpie.web.description',
        'Start Magpie Web UI on demand to inspect requests, providers, or routing rules.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.webUi', 'magpie web'),
        ...keyword('settings.magpie.search.controlPlane', 'control plane')
      ]
    }
  ]
}
