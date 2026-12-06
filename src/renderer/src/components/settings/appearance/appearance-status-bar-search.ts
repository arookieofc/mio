import type { StatusBarItem } from '../../../../../shared/ui-chrome/ui-chrome-types'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'

type StatusBarToggleDefinition = {
  id: StatusBarItem
  title: string
  description: string
  keywords: readonly string[]
  toggleDescription: string
}

const usageKeyword = () =>
  translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage')

const tokenUsageKeywords = () => [
  ...usageKeyword(),
  ...translateSearchKeyword('auto.components.settings.appearance.search.afbb6a3767', 'tokens'),
  ...translateSearchKeyword('auto.components.settings.appearance.search.edbf0f63a0', 'cost')
]

const subscriptionUsageKeywords = () => [
  ...usageKeyword(),
  ...translateSearchKeyword('auto.components.settings.appearance.search.de586def95', 'subscription')
]

const statusBarToggles = (): readonly StatusBarToggleDefinition[] => [
  {
    id: 'claude',
    title: translate('auto.components.settings.appearance.search.931c53cd16', 'Claude usage'),
    description: translate(
      'auto.components.settings.appearance.search.de50c6f516',
      'Show Claude token and cost usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.c9fe3a7876', 'claude'),
      ...tokenUsageKeywords(),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.dea0a9a665',
        'anthropic'
      )
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.claudeToggleDescription',
      'Show Claude token and cost usage for the active workspace.'
    )
  },
  {
    id: 'codex',
    title: translate('auto.components.settings.appearance.search.40c10c4deb', 'Codex usage'),
    description: translate(
      'auto.components.settings.appearance.search.e9e4412545',
      'Show Codex token and cost usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.8dfd676c28', 'codex'),
      ...tokenUsageKeywords(),
      ...translateSearchKeyword('auto.components.settings.appearance.search.97957e374e', 'openai')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.codexToggleDescription',
      'Show Codex token and cost usage for the active workspace.'
    )
  },
  {
    id: 'opencode-go',
    title: translate('auto.components.settings.appearance.search.20e7d30150', 'OpenCode Go usage'),
    description: translate(
      'auto.components.settings.appearance.search.7f72de7cbe',
      'Show OpenCode Go token and cost usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.a9d56852eb',
        'opencode'
      ),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.d77537b580',
        'opencode-go'
      ),
      ...tokenUsageKeywords()
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.opencodeGoToggleDescription',
      'Show OpenCode Go token and cost usage for the active workspace.'
    )
  },
  {
    id: 'kimi',
    title: translate('auto.components.settings.appearance.search.c29089716e', 'Kimi usage'),
    description: translate(
      'auto.components.settings.appearance.search.c927a155d5',
      'Show Kimi subscription usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.40e5c3c285', 'kimi'),
      ...subscriptionUsageKeywords(),
      ...translateSearchKeyword('auto.components.settings.appearance.search.35565867cb', 'moonshot')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.kimiToggleDescription',
      'Show Kimi subscription usage for the active workspace.'
    )
  },
  {
    id: 'minimax',
    title: translate('auto.components.settings.appearance.search.96e32c1118', 'MiniMax usage'),
    description: translate(
      'auto.components.settings.appearance.search.e46178eb1b',
      'Show MiniMax subscription usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.d16378a88f', 'minimax'),
      ...subscriptionUsageKeywords(),
      ...translateSearchKeyword('auto.components.settings.appearance.search.d9e7cef86f', 'cookie'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.25e51b62ee',
        'rate limit'
      )
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.minimaxToggleDescription',
      'Show MiniMax subscription usage for the active workspace.'
    )
  },
  {
    id: 'grok',
    title: translate('auto.components.settings.appearance.search.ca64c95969', 'Grok usage'),
    description: translate(
      'auto.components.settings.appearance.search.e7d1b0f3a5',
      'Show Grok weekly credit usage from Grok CLI OAuth.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.d6c0a9e2f4', 'grok'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.c5b9f8d1e3', 'xai'),
      ...subscriptionUsageKeywords()
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.grokToggleDescription',
      'Show Grok subscription credit usage when signed in via Grok CLI.'
    )
  },
  {
    id: 'cursor',
    title: translate(
      'auto.components.settings.appearance.search.cursor.34f2b8c539',
      'Cursor usage'
    ),
    description: translate(
      'auto.components.settings.appearance.search.cursor.description',
      'Show Cursor plan usage from the Cursor sign-in on this computer.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.cursor.kw.cursor',
        'cursor'
      ),
      ...subscriptionUsageKeywords()
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.cursorToggleDescription',
      'Show Cursor plan usage when signed in through cursor-agent or Cursor IDE.'
    )
  },
  {
    id: 'zcode',
    title: translate('auto.components.settings.appearance.search.183e6b8ef9', 'ZCode usage'),
    description: translate(
      'auto.components.settings.appearance.search.zcodeUsageDescription',
      'Show ZCode Coding Plan quota usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.zcode', 'zcode'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.zai', 'zai'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.glm', 'glm')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.zcodeToggleDescription',
      'Show ZCode Coding Plan quota usage.'
    )
  },
  {
    id: 'muse',
    title: translate('auto.components.settings.appearance.search.e8d2710689', 'Muse usage'),
    description: translate(
      'auto.components.settings.appearance.search.museUsageDescription',
      'Show Muse subscription quota in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.muse', 'muse'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.00a028f25f', 'usage'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.meta', 'meta')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.museToggleDescription',
      'Show Muse subscription quota from the Muse CLI.'
    )
  },
  {
    id: 'ssh',
    title: translate('auto.components.settings.appearance.search.20b33a61c8', 'Remote hosts'),
    description: translate(
      'auto.components.settings.appearance.search.f17d66d0d2',
      'Show remote host connection status in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.6ecad74eb3', 'ssh'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.a278406ed5', 'remote'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.f4997e0f8a',
        'connection'
      ),
      ...translateSearchKeyword('auto.components.settings.appearance.search.fe192b060e', 'host')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.sshToggleDescription',
      'Show configured SSH and remote Mio hosts when any are available.'
    )
  },
  {
    id: 'resource-usage',
    title: translate('auto.components.settings.appearance.search.b8dc238d07', 'Resource manager'),
    description: translate(
      'auto.components.settings.appearance.search.81ef5abc2f',
      'Show CPU, memory, terminal sessions, and workspace disk usage in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.c690a15849',
        'resource'
      ),
      ...translateSearchKeyword('auto.components.settings.appearance.search.9c4d5f0894', 'manager'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.4355f18ac6', 'memory'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.4ddbde4999', 'cpu'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.96b4fb0064',
        'terminal'
      ),
      ...translateSearchKeyword('auto.components.settings.appearance.search.90bdc043ea', 'disk'),
      ...translateSearchKeyword('auto.components.settings.appearance.search.cb1cc62cf8', 'space')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.resourceUsageToggleDescription',
      'Show the Resource Manager. Click it for CPU, memory, sessions, daemon controls, and workspace disk scans.'
    )
  },
  {
    id: 'ports',
    title: translate('auto.components.settings.appearance.search.cf409b6c4d', 'Ports'),
    description: translate(
      'auto.components.settings.appearance.search.0ececfa190',
      'Show live workspace ports in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('auto.components.settings.appearance.search.006e67b279', 'ports'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.46d21eef62',
        'localhost'
      ),
      ...translateSearchKeyword('auto.components.settings.appearance.search.43cfba3b95', 'server'),
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.dc02c8759d',
        'workspace'
      )
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.portsToggleDescription',
      'Show live workspace ports. Click it for workspace-scoped ports and external listeners.'
    )
  },
  {
    id: 'git-blame',
    title: translate('settings.appearance.statusBar.gitBlameTitle', 'Git blame'),
    description: translate(
      'settings.appearance.statusBar.gitBlameDescription',
      'Show who last changed the cursor line in the status bar.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.appearance.statusBar.gitBlameKeywordBlame', 'blame'),
      ...translateSearchKeyword('settings.appearance.statusBar.gitBlameKeywordAuthor', 'author'),
      ...translateSearchKeyword('settings.appearance.statusBar.gitBlameKeywordCommit', 'commit')
    ],
    toggleDescription: translate(
      'settings.appearance.statusBar.gitBlameToggleDescription',
      'Show the author and age of the cursor line. Click it to open the commit.'
    )
  }
]

export const getStatusBarToggles = createLocalizedCatalog(() =>
  statusBarToggles().map((definition) => ({
    ...definition,
    keywords: [
      ...translateSearchKeyword(
        'auto.components.settings.appearance.search.896eb53fd4',
        'status bar'
      ),
      ...definition.keywords
    ]
  }))
)
