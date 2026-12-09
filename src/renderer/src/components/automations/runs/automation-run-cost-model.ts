import type { AutomationRunUsage } from '../../../../../shared/automations/history/automation-run'

export type AutomationRunCostCategory =
  | 'input'
  | 'output'
  | 'cacheRead'
  | 'cacheWrite'
  | 'reasoning'
  | 'other'

export type AutomationRunCostRow = {
  key: AutomationRunCostCategory
  tokens: number
  /** Only set when the provider priced the run; categories share the run total by token share. */
  costUsd: number | null
  /** Fraction of the run's tokens, 0–1. */
  share: number
}

export type AutomationRunCostModel = {
  rows: AutomationRunCostRow[]
  totalTokens: number | null
  totalCostUsd: number | null
  /** Per-category cost is an allocation, never a separately observed figure. */
  costAllocatedByTokens: boolean
  unavailableMessage: string | null
}

const CATEGORY_TOKENS: readonly [
  Exclude<AutomationRunCostCategory, 'other'>,
  (usage: AutomationRunUsage) => number | null
][] = [
  ['input', (usage) => usage.inputTokens],
  ['output', (usage) => usage.outputTokens],
  ['cacheRead', (usage) => usage.cacheReadTokens],
  ['cacheWrite', (usage) => usage.cacheWriteTokens],
  ['reasoning', (usage) => usage.reasoningOutputTokens]
]

function isObserved(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0
}

export function buildAutomationRunCostModel(
  usage: AutomationRunUsage | null | undefined
): AutomationRunCostModel {
  if (!usage || usage.status !== 'known') {
    return {
      rows: [],
      totalTokens: null,
      totalCostUsd: null,
      costAllocatedByTokens: false,
      unavailableMessage: usage?.unavailableMessage ?? 'Usage is unavailable for this run.'
    }
  }
  const totalTokens = isObserved(usage.totalTokens)
    ? usage.totalTokens
    : CATEGORY_TOKENS.reduce((sum, [, read]) => sum + (read(usage) ?? 0), 0)
  const observed: { key: AutomationRunCostCategory; tokens: number }[] = CATEGORY_TOKENS.flatMap(
    ([key, read]) => {
      const tokens = read(usage)
      return isObserved(tokens) ? [{ key, tokens }] : []
    }
  )
  const observedSum = observed.reduce((sum, row) => sum + row.tokens, 0)
  // Why: providers report totals that may include tokens no split names; one remainder row keeps the sum exact.
  if (totalTokens > observedSum) {
    observed.push({ key: 'other', tokens: totalTokens - observedSum })
  }
  const denominator = observed.reduce((sum, row) => sum + row.tokens, 0)
  const totalCostUsd = isObserved(usage.estimatedCostUsd) ? usage.estimatedCostUsd : null
  const costAllocatedByTokens = totalCostUsd !== null && denominator > 0
  const rows = observed
    .sort((left, right) => right.tokens - left.tokens)
    .map(({ key, tokens }) => ({
      key,
      tokens,
      costUsd: costAllocatedByTokens ? (tokens / denominator) * totalCostUsd : null,
      share: denominator > 0 ? tokens / denominator : 0
    }))
  return {
    rows,
    totalTokens: totalTokens > 0 ? totalTokens : null,
    totalCostUsd,
    costAllocatedByTokens,
    unavailableMessage: null
  }
}
