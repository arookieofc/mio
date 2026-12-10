import type { AutomationRunUsage } from '../../shared/automations/history/automation-run'
import type { CodexUsagePersistedState } from './types'
import { estimateCostUsd } from './codex-usage-cost-estimate'
import { addUsageTotals, emptyUsageTotals } from '../usage/rollups/usage-token-rollups'
import {
  resolveProviderAutomationRunUsage,
  type AutomationUsageLookupInput
} from '../usage/provider-lifecycle/automation-run-usage-attribution'

export type { AutomationUsageLookupInput } from '../usage/provider-lifecycle/automation-run-usage-attribution'

type CodexAutomationAttributionDeps = {
  /** Read state after refresh, which may replace the persisted snapshot. */
  getState: () => CodexUsagePersistedState
  refresh: (force: boolean) => Promise<{ lastScanError: string | null }>
  isScanning: () => boolean
}

export async function resolveCodexAutomationRunUsage(
  input: AutomationUsageLookupInput,
  deps: CodexAutomationAttributionDeps
): Promise<AutomationRunUsage> {
  return resolveProviderAutomationRunUsage('codex', input, deps, (session, locations) => {
    const totals = locations.reduce(
      (acc, entry) => {
        acc.events += entry.eventCount
        addUsageTotals(acc, entry)
        acc.longContextInputTokens += entry.longContextInputTokens
        acc.longContextCachedInputTokens += entry.longContextCachedInputTokens
        acc.longContextOutputTokens += entry.longContextOutputTokens
        return acc
      },
      {
        events: 0,
        ...emptyUsageTotals(),
        longContextInputTokens: 0,
        longContextCachedInputTokens: 0,
        longContextOutputTokens: 0
      }
    )
    const scopedModelRows = session.locationModelBreakdown.filter(
      (entry) => entry.worktreeId === input.worktreeId
    )
    const modelRows = scopedModelRows.length > 0 ? scopedModelRows : session.modelBreakdown
    const modelLabels = [...new Set(modelRows.map((entry) => entry.modelLabel))]
    let estimatedCostUsd = 0
    let hasKnownCost = false
    if (scopedModelRows.length > 0) {
      for (const modelRow of scopedModelRows) {
        const cost = estimateCostUsd(modelRow.modelKey, modelRow)
        if (cost !== null) {
          hasKnownCost = true
          estimatedCostUsd += cost
        }
      }
    } else if (!session.hasMixedModels) {
      const cost = estimateCostUsd(session.primaryModel, totals)
      if (cost !== null) {
        hasKnownCost = true
        estimatedCostUsd += cost
      }
    }

    return {
      model:
        modelLabels.length === 1
          ? modelLabels[0]
          : session.hasMixedModels
            ? 'Mixed models'
            : session.primaryModel,
      inputTokens: totals.inputTokens,
      outputTokens: totals.outputTokens,
      cacheReadTokens: totals.cachedInputTokens,
      cacheWriteTokens: null,
      reasoningOutputTokens: totals.reasoningOutputTokens,
      totalTokens: totals.totalTokens,
      estimatedCostUsd: hasKnownCost ? estimatedCostUsd : null,
      estimatedCostSource: hasKnownCost ? 'api_equivalent' : null
    }
  })
}
