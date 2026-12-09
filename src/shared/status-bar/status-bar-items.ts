export const STATUS_BAR_ITEM_IDS = [
  'claude',
  'codex',
  'antigravity',
  'opencode-go',
  'kimi',
  'minimax',
  'grok',
  'cursor',
  'zcode',
  'muse',
  'ssh',
  'resource-usage',
  'ports',
  'git-blame'
] as const

export type StatusBarItem = (typeof STATUS_BAR_ITEM_IDS)[number]
