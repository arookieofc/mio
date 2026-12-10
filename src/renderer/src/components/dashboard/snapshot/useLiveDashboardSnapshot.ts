import { useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useRuntimeStatusByEnvironmentId } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { useAppStore } from '@/store/index'
import { useStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import type { DashboardSnapshot } from '../../../../../shared/agent-status/presentation/dashboard-snapshot'
import { buildDashboardSnapshot } from './build-dashboard-snapshot'
import { createDashboardSnapshotReuse } from './dashboard-snapshot-reuse'
import {
  selectDetectedWorktreesByRepo,
  selectFolderWorkspaces,
  selectWorktreesByRepo
} from '@/store/workspaces/catalog/workspace-record-fields'

/** Build in-window snapshots from the store; pop-out windows instead receive the bridge’s serialized version of the same builder. */
export function useLiveDashboardSnapshot(): DashboardSnapshot {
  // oxlint-disable app-store-performance/no-whole-hot-map-selector -- the fleet dashboard renders every entry across all worktrees, so it must subscribe to the whole maps
  const inputs = useAppStore(
    useShallow((s) => ({
      activeWorktreeId: s.activeWorktreeId,
      activeWorkspaceExecutionHostId: s.activeWorkspaceExecutionHostId,
      repos: s.repos,
      worktreesByRepo: selectWorktreesByRepo(s),
      tabsByWorktree: s.tabsByWorktree,
      unifiedTabsByWorktree: s.unifiedTabsByWorktree,
      migrationUnsupportedByPtyId: s.migrationUnsupportedByPtyId,
      runtimeAgentOrchestrationByPaneKey: s.runtimeAgentOrchestrationByPaneKey,
      remoteAgentOrchestrationByHost: s.remoteAgentOrchestrationByHost,
      terminalLayoutsByTabId: s.terminalLayoutsByTabId,
      ptyIdsByTabId: s.ptyIdsByTabId,
      runtimePaneTitlesByTabId: s.runtimePaneTitlesByTabId,
      acknowledgedAgentsByPaneKey: s.acknowledgedAgentsByPaneKey,
      hostedReviewCache: s.hostedReviewCache,
      prCache: s.prCache,
      settings: s.settings,
      workspaceStatuses: s.workspaceStatuses,
      // Idle dashboards need host changes even when no new agent status arrives.
      detectedWorktreesByRepo: selectDetectedWorktreesByRepo(s),
      folderWorkspaces: selectFolderWorkspaces(s),
      projectGroups: s.projectGroups,
      sshTargetLabels: s.sshTargetLabels,
      sshConnectionStates: s.sshConnectionStates,
      sshStateByEnvironment: s.sshStateByEnvironment,
      restoredRuntimeHostIdByWorkspaceSessionKey: s.restoredRuntimeHostIdByWorkspaceSessionKey,
      runtimeEnvironments: s.runtimeEnvironments,
      runtimeEnvironmentCatalogHydrated: s.runtimeEnvironmentCatalogHydrated,
      removedRuntimeEnvironmentIds: s.removedRuntimeEnvironmentIds,
      paneForegroundAgentByPaneKey: s.paneForegroundAgentByPaneKey
    }))
  )
  // oxlint-enable app-store-performance/no-whole-hot-map-selector
  const statusProjection = useAppStore((s) => s.agentStatusByPaneKey.projection)
  const statusCursor = useAppStore((s) => s.agentStatusByPaneKey.projection.changeCursor())
  const runtimeStatusByEnvironmentId = useRuntimeStatusByEnvironmentId()
  // Freshness can change buckets without map writes; the epoch invalidates stale-decay memos.
  const agentStatusEpoch = useAppStore((s) => s.agentStatusEpoch)
  const chatNames = useStructuredChatTabNames()

  const reuse = useRef<ReturnType<typeof createDashboardSnapshotReuse>>(undefined!)
  reuse.current ??= createDashboardSnapshotReuse()

  return useMemo(
    // Read the clock when the freshness epoch invalidates this memo, matching row derivation.
    () =>
      buildDashboardSnapshot(
        {
          ...inputs,
          chatNames,
          agentStatusByPaneKey: useAppStore.getState().agentStatusByPaneKey,
          runtimeStatusByEnvironmentId,
          // Read launch identity non-reactively because Shift+Enter routing does not depend on it; match the bridge gate.
          agentLaunchConfigByPaneKey: useAppStore.getState().agentLaunchConfigByPaneKey
        },
        Date.now(),
        { reuse: reuse.current }
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      inputs,
      chatNames,
      statusProjection,
      statusCursor,
      runtimeStatusByEnvironmentId,
      agentStatusEpoch
    ]
  )
}
