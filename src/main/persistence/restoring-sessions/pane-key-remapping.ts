import type { PersistedState } from '../../../shared/mio-profiles/persisted-state-types'
import { isTerminalLeafId, makePaneKey } from '../../../shared/workspace-layout/stable-pane-id'

type PaneKeyRemaps = ReadonlyMap<string, string>

export function indexLegacyPaneKeyRemaps(
  leafIdsByTab: ReadonlyMap<string, ReadonlyMap<string, string>>
): PaneKeyRemaps {
  const remaps = new Map<string, string>()
  for (const [tabId, leaves] of leafIdsByTab) {
    if (!tabId || tabId.includes(':')) {
      continue
    }
    for (const [leafId, target] of leaves) {
      if (leafId && leafId !== target && !isTerminalLeafId(leafId) && isTerminalLeafId(target)) {
        remaps.set(`${tabId}:${leafId}`, makePaneKey(tabId, target))
      }
    }
  }
  return remaps
}

function remapPaneKeys<T extends number>(
  values: Record<string, T> | undefined,
  remaps: PaneKeyRemaps
): { values: Record<string, T> | undefined; changed: boolean } {
  if (!values || remaps.size === 0) {
    return { values, changed: false }
  }
  // Probe live legacy aliases, not the accumulated history in each record.
  let changed = false
  for (const paneKey of remaps.keys()) {
    if (Object.prototype.propertyIsEnumerable.call(values, paneKey)) {
      changed = true
      break
    }
  }
  if (!changed) {
    return { values, changed }
  }
  const next: Record<string, T> = {}
  for (const [paneKey, value] of Object.entries(values)) {
    const target = remaps.get(paneKey) ?? paneKey
    const existing = next[target]
    next[target] = existing === undefined ? value : (Math.max(existing, value) as T)
  }
  return { values: next, changed }
}

export function remapAcknowledgedAgentPaneKeys(
  acknowledgements: PersistedState['ui']['acknowledgedAgentsByPaneKey'],
  remaps: PaneKeyRemaps
): { acknowledgements: PersistedState['ui']['acknowledgedAgentsByPaneKey']; changed: boolean } {
  const result = remapPaneKeys(acknowledgements, remaps)
  return { acknowledgements: result.values, changed: result.changed }
}

export function remapManuallyUnreadTurnPaneKeys(
  turns: PersistedState['ui']['manuallyUnreadTurnsByPaneKey'],
  remaps: PaneKeyRemaps
): { turns: PersistedState['ui']['manuallyUnreadTurnsByPaneKey']; changed: boolean } {
  const result = remapPaneKeys(turns, remaps)
  return { turns: result.values, changed: result.changed }
}

export function remapActivityClearedAtPaneKeys(
  cutoffs: PersistedState['ui']['activityClearedAtByPaneKey'],
  remaps: PaneKeyRemaps
): { cutoffs: PersistedState['ui']['activityClearedAtByPaneKey']; changed: boolean } {
  const result = remapPaneKeys(cutoffs, remaps)
  return { cutoffs: result.values, changed: result.changed }
}
