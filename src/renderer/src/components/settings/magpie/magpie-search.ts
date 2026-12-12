import type { SettingsSearchEntry } from '../search/settings-search'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { searchKeywordTranslator } from '../search/settings-search-keywords'

export const MAGPIE_ACCOUNTS_SECTION_ID = 'magpie-accounts'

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
    },
    {
      title: t('settings.magpie.accounts.title', 'Subscription accounts'),
      description: t(
        'settings.magpie.accounts.description',
        'Subscription sign-ins Magpie serves requests on, with their allowance windows.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.accounts', 'subscription accounts'),
        ...keyword('settings.magpie.search.signIns', 'sign-ins'),
        ...keyword('settings.magpie.search.providerAccounts', 'AI provider accounts'),
        ...keyword(
          'settings.magpie.search.claudeCodexAccounts',
          'Claude Codex Antigravity Copilot Gemini'
        ),
        ...keyword('settings.magpie.search.switchAccount', 'switch add account')
      ],
      cmdJKeywords: [
        'accounts',
        'subscription',
        'claude',
        'codex',
        'antigravity',
        'copilot',
        'gemini'
      ],
      targetSectionId: MAGPIE_ACCOUNTS_SECTION_ID
    },
    {
      title: t('settings.magpie.providers.title', 'Providers overview'),
      description: t(
        'settings.magpie.providers.description',
        'Every provider Magpie knows, its sign-in and how many models it serves. Keys are never shown.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.providers', 'providers'),
        ...keyword('settings.magpie.search.vendors', 'vendors')
      ],
      cmdJKeywords: ['providers'],
      targetSectionId: 'magpie-providers'
    },
    {
      title: t('settings.magpie.sessions.title', 'Sessions spend'),
      description: t(
        'settings.magpie.sessions.description',
        'Local agent session spend recorded by Magpie, per day and per model.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.sessions', 'sessions'),
        ...keyword('settings.magpie.search.spend', 'spend')
      ],
      cmdJKeywords: ['spend'],
      targetSectionId: 'magpie-sessions'
    },
    {
      title: t('settings.magpie.logs.title', 'Diagnostic logs'),
      description: t(
        'settings.magpie.logs.description',
        'The Magpie app log with keys masked. Attach it when reporting gateway issues.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.logs', 'logs'),
        ...keyword('settings.magpie.search.diagnostics', 'diagnostics')
      ],
      cmdJKeywords: ['logs'],
      targetSectionId: 'magpie-logs'
    },
    {
      title: t('settings.magpie.requests.title', 'Recent requests'),
      description: t(
        'settings.magpie.requests.description',
        'Recent gateway calls with routed model, latency, tokens, cost, and error status.'
      ),
      keywords: [
        ...keyword('settings.magpie.search.requests', 'requests'),
        ...keyword('settings.magpie.search.traffic', 'traffic'),
        ...keyword('settings.magpie.search.calls', 'calls')
      ],
      cmdJKeywords: ['requests'],
      targetSectionId: 'magpie-requests'
    }
  ]
}
