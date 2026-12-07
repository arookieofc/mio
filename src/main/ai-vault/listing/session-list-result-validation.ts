import 'zod'
import '../../../shared/schema/lazy-zod-schema'
import '../../../shared/ai-vault/contracts/ai-vault-session-account-home'
import {
  AI_VAULT_AGENTS,
  type AiVaultAgent
} from '../../../shared/ai-vault/contracts/ai-vault-types'
import '../../../shared/execution-host/execution-host'
import '../../../shared/ai-vault/scanning/ai-vault-scan-issue-copy'

const aiVaultAgentSet = new Set<string>(AI_VAULT_AGENTS)

export function isAiVaultAgent(agent: string): agent is AiVaultAgent {
  return aiVaultAgentSet.has(agent)
}
