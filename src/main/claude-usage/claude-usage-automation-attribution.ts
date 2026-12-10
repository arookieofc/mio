import type { AutomationRunUsage } from '../../shared/automations/history/automation-run'
import type { ClaudeUsagePersistedState } from './types'
import { estimateCostUsd } from './claude-model-pricing'
import { addBillableTokens, NO_TOKENS, type ClaudeBillableTokens } from './claude-billable-tokens'
import {
  resolveProviderAutomationRunUsage,
  type AutomationUsageLookupInput
} from '../usage/provider-lifecycle/automation-run-usage-attribution'

export type { AutomationUsageLookupInput } from '../usage/provider-lifecycle/automation-run-usage-attribution'

type ClaudeUsageStateAccess = {
  getState: () => ClaudeUsagePersistedState
  refresh: (force: boolean) => Promise<{ lastScanError: string | null }>
  isScanning: () => boolean
}

export async function resolveAutomationRunUsage(
  input: AutomationUsageLookupInput,
  access: ClaudeUsageStateAccess
): Promise<AutomationRunUsage> {
  return resolveProviderAutomationRunUsage('claude', input, access, (session, locations) => {
    const totals = locations.reduce<ClaudeBillableTokens>(addBillableTokens, NO_TOKENS)
    const estimatedCostUsd = estimateCostUsd(session.model, totals)
    return {
      model: session.model,
      inputTokens: totals.inputTokens,
      outputTokens: totals.outputTokens,
      cacheReadTokens: totals.cacheReadTokens,
      cacheWriteTokens: totals.cacheWriteTokens,
      reasoningOutputTokens: null,
      totalTokens:
        totals.inputTokens + totals.outputTokens + totals.cacheReadTokens + totals.cacheWriteTokens,
      estimatedCostUsd,
      estimatedCostSource: estimatedCostUsd === null ? null : 'api_equivalent'
    }
  })
}
