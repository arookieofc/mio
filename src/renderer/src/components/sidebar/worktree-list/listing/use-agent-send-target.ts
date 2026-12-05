import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { deriveRunningAgentSendTargets } from '@/lib/agent-session/messaging/running-agent-targets'
import { selectSendApprovalGuardEnvironmentIds } from '@/runtime/hosts/capabilities/send-approval-guard-hosts'

// Force the picker’s target workspace visible only while a running agent there can receive the message.
export function useAgentSendTargetWorktreeId(): string | null {
  return useAppStoreWithHostStatuses((s, statuses) => {
    const mode = s.agentSendPopoverTargetMode
    // Why: eligibility only matters while the picker is open; when closed, don't scan or re-render on layout churn.
    if (!mode) {
      return null
    }
    // Why: eligibility can flip when the stale-boundary scheduler bumps this epoch without replacing the status map.
    void s.agentStatusEpoch
    const targets = deriveRunningAgentSendTargets(
      {
        agentStatusByPaneKey: s.agentStatusByPaneKey,
        tabsByWorktree: s.tabsByWorktree,
        unifiedTabsByWorktree: s.unifiedTabsByWorktree,
        terminalLayoutsByTabId: s.terminalLayoutsByTabId,
        ptyIdsByTabId: s.ptyIdsByTabId,
        runtimePaneTitlesByTabId: s.runtimePaneTitlesByTabId,
        sendApprovalGuardEnvironmentIds: selectSendApprovalGuardEnvironmentIds(statuses)
      },
      mode.worktreeId
    )
    return targets.some((target) => target.status === 'eligible') ? mode.worktreeId : null
  })
}
