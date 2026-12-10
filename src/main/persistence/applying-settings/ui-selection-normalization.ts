import type { PersistedState } from '../../../shared/mio-profiles/persisted-state-types'
import { getDefaultUIState } from '../../../shared/mio-profiles/constants'
import { isPluginPanelTabKey } from '../../../shared/plugins/manifest/plugin-manifest'
import type { PersistedUIState } from '../../../shared/mio-profiles/persisted-ui-state-types'
import { normalizeExplorerDisplayRootByWorktree } from '../../../shared/file-listing/file-explorer-display-root'
import { normalizeAgentActivityDisplayMode } from '../../../shared/agent-status/presentation/agent-activity-display-mode'
import { normalizeWorktreeCardProperties } from '../../../shared/worktree/row-display/card-properties'
import {
  normalizeWorkspaceStatuses,
  clampWorkspaceBoardColumnWidth,
  clampWorkspaceBoardOpacity
} from '../../../shared/workspace/status/workspace-statuses'
import { normalizeUsagePercentageDisplay } from '../../../shared/agent-usage/display/usage-percentage-display'
import { normalizeStatusBarUsageMode } from '../../../shared/status-bar/status-bar-usage-mode'
import { normalizeStatusBarUsageFormat } from '../../../shared/status-bar/status-bar-usage-format'
import { clampMarkdownTocPanelWidth } from '../../../shared/editor/markdown/markdown-toc-panel-width'
import { normalizeSidebarBotsHeight } from '../../../shared/sidebar-bots-height'
import { clampCombinedDiffFileTreeWidth } from '../../../shared/source-control/diff/combined-diff-file-tree-width'
import {
  normalizeVisibleExecutionHostIds,
  normalizeExecutionHostOrder
} from '../../../shared/execution-host/execution-host'
import { normalizeManualRepoOrder } from '../../../shared/repository/manual-repo-order'
import { normalizeBrowserPageZoomLevel } from '../../../shared/browser/site-settings/browser-page-zoom'

export function normalizeGroupBy(groupBy: unknown): PersistedState['ui']['groupBy'] {
  if (
    groupBy === 'none' ||
    groupBy === 'workspace-status' ||
    groupBy === 'repo' ||
    groupBy === 'pr-status'
  ) {
    return groupBy
  }
  if (groupBy === 'flat') {
    return 'none'
  }
  return getDefaultUIState().groupBy
}

/** Drops non-boolean values and unsafe record keys from a persisted per-worktree flag map. */
function normalizeBooleanByWorktree(value: unknown): Record<string, boolean> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return {}
  }
  const out: Record<string, boolean> = {}
  for (const [worktreeId, flag] of Object.entries(value as Record<string, unknown>)) {
    if (
      !worktreeId ||
      worktreeId === '__proto__' ||
      worktreeId === 'constructor' ||
      worktreeId === 'prototype' ||
      typeof flag !== 'boolean'
    ) {
      continue
    }
    out[worktreeId] = flag
  }
  return out
}

/** Normalizes the persisted per-worktree Explorer dotfile visibility map. */
export function normalizeShowDotfilesByWorktree(value: unknown): Record<string, boolean> {
  return normalizeBooleanByWorktree(value)
}

/** Normalizes the persisted per-worktree notification mute map. */
export function normalizeNotificationsMutedByWorktree(value: unknown): Record<string, boolean> {
  return normalizeBooleanByWorktree(value)
}

export function normalizeSortBy(sortBy: unknown): PersistedState['ui']['sortBy'] {
  if (
    sortBy === 'smart' ||
    sortBy === 'recent' ||
    sortBy === 'repo' ||
    sortBy === 'name' ||
    sortBy === 'manual'
  ) {
    return sortBy
  }
  return getDefaultUIState().sortBy
}

export function normalizeProjectOrderBy(
  projectOrderBy: unknown
): PersistedState['ui']['projectOrderBy'] {
  if (projectOrderBy === 'manual' || projectOrderBy === 'recent') {
    return projectOrderBy
  }
  return getDefaultUIState().projectOrderBy
}

export function normalizeRightSidebarTab(tab: unknown): PersistedState['ui']['rightSidebarTab'] {
  if (
    tab === 'explorer' ||
    tab === 'search' ||
    tab === 'vault' ||
    tab === 'workspaces' ||
    tab === 'pr-checks' ||
    tab === 'source-control' ||
    tab === 'checks' ||
    tab === 'ports' ||
    tab === 'bot-activity' ||
    tab === 'bot-automations' ||
    tab === 'bot-connectors' ||
    tab === 'bot-chats'
  ) {
    return tab
  }
  // Accept valid plugin panel keys so restored tabs do not fall back to Explorer.
  if (typeof tab === 'string' && isPluginPanelTabKey(tab)) {
    return tab
  }
  return getDefaultUIState().rightSidebarTab
}

export function normalizeRightSidebarExplorerView(
  view: unknown,
  tab?: unknown
): PersistedState['ui']['rightSidebarExplorerView'] {
  if (view === 'files' || view === 'search') {
    return view
  }
  // Legacy Search tabs lack explorer view; explicit views still take precedence.
  if (tab === 'search') {
    return 'search'
  }
  return getDefaultUIState().rightSidebarExplorerView
}

export function normalizePersistedUIFields(
  saved: Partial<PersistedUIState> | undefined,
  updates: Partial<PersistedUIState> = {}
) {
  const updated = <K extends keyof PersistedUIState>(key: K): PersistedUIState[K] | undefined =>
    updates[key] !== undefined ? updates[key] : saved?.[key]

  return {
    groupBy: normalizeGroupBy(updates.groupBy || saved?.groupBy),
    sortBy: normalizeSortBy(updates.sortBy || saved?.sortBy),
    projectOrderBy: normalizeProjectOrderBy(updates.projectOrderBy || saved?.projectOrderBy),
    worktreeCardProperties: normalizeWorktreeCardProperties(updated('worktreeCardProperties')),
    agentActivityDisplayMode: normalizeAgentActivityDisplayMode(
      updated('agentActivityDisplayMode')
    ),
    workspaceStatuses: normalizeWorkspaceStatuses(updated('workspaceStatuses')),
    workspaceBoardOpacity: clampWorkspaceBoardOpacity(
      updates.workspaceBoardOpacity ?? saved?.workspaceBoardOpacity
    ),
    workspaceBoardColumnWidth: clampWorkspaceBoardColumnWidth(
      updates.workspaceBoardColumnWidth ?? saved?.workspaceBoardColumnWidth
    ),
    // Explicit null resets the saved height.
    sidebarBotsHeight: normalizeSidebarBotsHeight(updated('sidebarBotsHeight')) ?? undefined,
    sidebarProjectsFirst: (updates.sidebarProjectsFirst ?? saved?.sidebarProjectsFirst) === true,
    syncTaskStatusFromWorkspaceBoard: updated('syncTaskStatusFromWorkspaceBoard') === true,
    usagePercentageDisplay: normalizeUsagePercentageDisplay(
      updates.usagePercentageDisplay ?? saved?.usagePercentageDisplay
    ),
    statusBarUsageMode: normalizeStatusBarUsageMode(
      updates.statusBarUsageMode ?? saved?.statusBarUsageMode
    ),
    statusBarUsageFormat: normalizeStatusBarUsageFormat(
      updates.statusBarUsageFormat ?? saved?.statusBarUsageFormat
    ),
    markdownTocPanelWidth: clampMarkdownTocPanelWidth(
      updates.markdownTocPanelWidth ?? saved?.markdownTocPanelWidth
    ),
    combinedDiffFileTreeWidth: clampCombinedDiffFileTreeWidth(
      updates.combinedDiffFileTreeWidth ?? saved?.combinedDiffFileTreeWidth
    ),
    visibleWorkspaceHostIds: normalizeVisibleExecutionHostIds(updated('visibleWorkspaceHostIds')),
    agentsVisibleHostIds: normalizeVisibleExecutionHostIds(updated('agentsVisibleHostIds')),
    workspaceHostOrder: normalizeExecutionHostOrder(updated('workspaceHostOrder')),
    manualRepoOrder: normalizeManualRepoOrder(updated('manualRepoOrder')),
    browserDefaultZoomLevel: normalizeBrowserPageZoomLevel(
      updates.browserDefaultZoomLevel ?? saved?.browserDefaultZoomLevel
    ),
    explorerDisplayRootByWorktree: normalizeExplorerDisplayRootByWorktree(
      updated('explorerDisplayRootByWorktree')
    ),
    showDotfilesByWorktree: normalizeShowDotfilesByWorktree(updated('showDotfilesByWorktree')),
    notificationsMutedByWorktree: normalizeNotificationsMutedByWorktree(
      updated('notificationsMutedByWorktree')
    )
  }
}
