import {
  DEFAULT_AI_VAULT_SEARCH_SETTINGS,
  type AiVaultSearchSettings
} from '../../shared/ai-vault/search/ai-vault-search-settings'

// Read settings at each lazy spawn or respawn so children receive current consent.
let readSettings: (() => AiVaultSearchSettings) | null = null

export function sessionSearchPolicy(): AiVaultSearchSettings {
  return readSettings?.() ?? DEFAULT_AI_VAULT_SEARCH_SETTINGS
}
