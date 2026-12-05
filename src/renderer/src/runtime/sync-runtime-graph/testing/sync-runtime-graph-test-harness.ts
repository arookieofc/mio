import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import type { AppState } from '../../../store/types'

export function makeState(overrides: Partial<AppState> = {}): AppState {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: graph tests exercise only the snapshot fields defined here; no omitted actions are invoked.
  return {
    tabsByWorktree: {},
    terminalLayoutsByTabId: {},
    runtimePaneTitlesByTabId: {},
    groupsByWorktree: {},
    activeGroupIdByWorktree: {},
    unifiedTabsByWorktree: {},
    tabBarOrderByWorktree: {},
    activeFileId: null,
    activeFileIdByWorktree: {},
    activeTabType: 'terminal',
    activeTabTypeByWorktree: {},
    activeBrowserTabIdByWorktree: {},
    browserTabsByWorktree: {},
    browserPagesByWorkspace: {},
    browserCertificateFailuresByPageId: {},
    browserAudiblePageIds: {},
    browserAudioMutedTabIds: {},
    openFiles: [],
    editorDrafts: {},
    activeTabId: null,
    agentStatusByPaneKey: acceptedAgentStatuses(Object.entries({})),
    agentStatusEpoch: 0,
    ...overrides
  } as AppState
}
