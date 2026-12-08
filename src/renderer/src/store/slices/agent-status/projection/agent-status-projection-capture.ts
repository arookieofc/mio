import { AgentStatusProjectionState } from './agent-status-projection-state'

function copyMapEntries<Key, Value>(
  source: ReadonlyMap<Key, Value>,
  target: Map<Key, Value>
): void {
  for (const [key, value] of source) {
    target.set(key, value)
  }
}

export function captureProjectionState(
  data: AgentStatusProjectionState
): AgentStatusProjectionState {
  const captured = new AgentStatusProjectionState()
  Object.assign(captured.tabTypes, data.tabTypes)
  Object.assign(captured.unsafeTabs, data.unsafeTabs)
  captured.tabProjection = {
    tabAgentTypesByTabId: captured.tabTypes,
    nativeChatTabWideFallbackUnsafeTabsById: captured.unsafeTabs,
    revision: data.tabProjection.revision
  }
  captured.display = data.display.capture()
  captured.activeDashboardOwners = data.activeDashboardOwners
    ? new Set(data.activeDashboardOwners)
    : null
  captured.dashboardTotals = data.dashboardTotals
  captured.inputs = data.inputs
  captured.remoteRows = data.remoteRows
  captured.activeAgentCount = data.activeAgentCount
  for (const [tabId, bucket] of data.terminalTypes) {
    captured.terminalTypes.set(tabId, { leaves: new Map(bucket.leaves), output: bucket.output })
  }
  copyMapEntries(data.represented, captured.represented)
  captured.nextRank = data.nextRank
  captured.nextRowRevision = data.nextRowRevision
  captured.freshEvidence = data.freshEvidence
  captured.rowOwnersRevision = data.rowOwnersRevision
  captured.deadCandidates = data.deadCandidates.capture()
  captured.freshCandidates = data.freshCandidates.capture()
  captured.candidateExpiries = data.candidateExpiries.capture()
  copyMapEntries(data.orphanOwners, captured.orphanOwners)
  copyMapEntries(data.handleByKey, captured.handleByKey)
  copyMapEntries(data.acceptedTabByKey, captured.acceptedTabByKey)
  copyMapEntries(data.countedRows, captured.countedRows)
  copyMapEntries(data.countsByWorktree, captured.countsByWorktree)
  copyMapEntries(data.mobileOwners, captured.mobileOwners)
  copyMapEntries(data.mobileOutputs, captured.mobileOutputs)
  copyMapEntries(data.tabs, captured.tabs)
  copyMapEntries(data.tabWorktrees, captured.tabWorktrees)
  copyMapEntries(data.rows, captured.rows)
  copyMapEntries(data.rowsForSource, captured.rowsForSource)
  copyMapEntries(data.ownerForSource, captured.ownerForSource)
  copyMapEntries(data.fallbackRows, captured.fallbackRows)
  copyMapEntries(data.unsupportedRows, captured.unsupportedRows)
  copyMapEntries(data.contributions, captured.contributions)
  copyMapEntries(data.suppressed, captured.suppressed)
  copyMapEntries(data.suppressionsBySource, captured.suppressionsBySource)
  copyMapEntries(data.ranks, captured.ranks)
  copyMapEntries(data.candidates, captured.candidates)
  copyMapEntries(data.icons, captured.icons)
  copyMapEntries(data.fullRows, captured.fullRows)
  for (const field of [
    'orphansByOwner',
    'acceptedByTab',
    'fallbackByTab',
    'mobileKeys',
    'keysByHandle'
  ] as const) {
    for (const [key, value] of data[field]) {
      captured[field].set(key, new Set(value))
    }
  }
  for (const [key, value] of data.iconsByTab) {
    captured.iconsByTab.set(key, {
      ...value,
      live: new Set(value.live),
      done: new Set(value.done)
    })
  }
  const capturePanes = (panes: Record<string, ReadonlySet<string>>) =>
    Object.fromEntries(Object.entries(panes).map(([tab, ids]) => [tab, new Set(ids)]))
  for (const [key, value] of data.worktrees) {
    captured.worktrees.set(key, {
      ...value,
      keys: new Set(value.keys),
      counts: new Map(value.counts),
      attention: value.attention.map((heap) => heap.capture()),
      summary: {
        ...value.summary,
        agentStatusPaneIdsByTabId: capturePanes(value.summary.agentStatusPaneIdsByTabId),
        stalePaneIdsByTabId: capturePanes(value.summary.stalePaneIdsByTabId)
      }
    })
  }
  return captured
}
