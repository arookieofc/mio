// A paired server for the server layout frame tests: its session.tabs snapshots, its layout in the
// server's own ids, its status entry, and the layout streams the desktop opens to it.

import type { RuntimeEnvironmentStatus } from '../../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type {
  RuntimeMobileSessionTabsResult,
  RuntimeStatus
} from '../../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import {
  LAYOUT_INTENTS_RUNTIME_CAPABILITY,
  LAYOUT_REOPEN_HELD_PANES_CAPABILITY
} from '../../../../../../shared/workspace-layout/published-layout/layout-intents-capability'
import type {
  PublishedTab,
  PublishedWorkspaceLayout
} from '../../../../../../shared/workspace-layout/published-layout/workspace-layout-published'
import type { WorkspaceLayoutChangeFrame } from '../../../../../../shared/workspace-layout/published-layout/workspace-layout-stream-frames'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AppState } from '@/store/types'
import type { RuntimeLayoutStreamStatus } from '../../frames/runtime-layout-client'
import type { PublicKnownRuntimeEnvironment } from '../../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { publicRuntimeEnvironment } from '../../../rpc/testing/paired-runtime-environment-test-fixture'
import type { createTestStore } from '../../../../store/testing/app-store-test-fixture'

export const ENV = 'web-env-1'
export const WT = 'repo::/worktree'
export const NOW = 1_700_000_000_000
export const LEAF_ID = '11111111-1111-4111-8111-111111111111'
export const SECOND_LEAF_ID = '22222222-2222-4222-8222-222222222222'

export const HOST_GROUP = 'host-group-1'

/** One host terminal surface; a null handle is session.tabs' `pending-handle`. */
export function surface(hostTabId: string, leafId: string, terminal: string | null) {
  const base = {
    type: 'terminal' as const,
    id: `${hostTabId}::${leafId}`,
    title: hostTabId,
    parentTabId: hostTabId,
    leafId,
    isActive: hostTabId === 'host-tab-1'
  }
  return terminal === null
    ? { ...base, status: 'pending-handle' as const, terminal: null }
    : { ...base, status: 'ready' as const, terminal }
}

export function sessionTabs(
  surfaces: ReturnType<typeof surface>[],
  snapshotVersion: number
): RuntimeMobileSessionTabsResult {
  return {
    worktree: WT,
    publicationEpoch: 'epoch-1',
    snapshotVersion,
    activeGroupId: HOST_GROUP,
    activeTabId: surfaces.find((tab) => tab.isActive)?.id ?? null,
    activeTabType: 'terminal',
    tabs: surfaces
  }
}

/** A terminal tab as the server publishes it: its own ids, its own pty. */
export function serverTerminalTab(
  hostTabId: string,
  leafId: string,
  serverPtyId: string | null,
  createdAt = NOW
): PublishedTab {
  return {
    id: hostTabId,
    kind: 'terminal',
    entityId: hostTabId,
    executionHostId: 'local',
    createdAt,
    customTitle: null,
    color: null,
    isPinned: false,
    isPreview: false,
    terminal: {
      root: { type: 'leaf', leafId },
      panes: [{ leafId, ...(serverPtyId ? { ptyId: serverPtyId } : {}) }],
      defaultTitle: hostTabId
    }
  }
}

export function serverLayout(tabs: PublishedTab[]): PublishedWorkspaceLayout {
  return {
    worktreeId: WT,
    groups: [{ id: HOST_GROUP, tabIds: tabs.map((tab) => tab.id) }],
    groupLayout: { type: 'leaf', groupId: HOST_GROUP },
    tabs,
    editorFiles: [],
    browserTabs: []
  }
}

export function runtimeStatusEntry(
  runtimeId: string,
  capable: boolean,
  disconnected = false,
  reopensHeldPanes = false
): RuntimeEnvironmentStatus {
  const status: RuntimeStatus = {
    runtimeId,
    rendererGraphEpoch: 0,
    graphStatus: 'ready',
    authoritativeWindowId: null,
    liveTabCount: 0,
    liveLeafCount: 0,
    ...(capable
      ? {
          capabilities: [
            LAYOUT_INTENTS_RUNTIME_CAPABILITY,
            ...(reopensHeldPanes ? [LAYOUT_REOPEN_HELD_PANES_CAPABILITY] : [])
          ]
        }
      : {})
  }
  if (!disconnected) {
    return { status, checkedAt: 1 }
  }
  // A retired pairing: the verified status stays, and the host reads disconnected.
  return {
    status,
    checkedAt: 1,
    snapshot: {
      environmentId: 'unused',
      pairingRevision: 1,
      sequence: 1,
      checkedAt: 1,
      status,
      verification: 'verified',
      transport: 'ready',
      retired: true
    }
  }
}

/** A paired server as the catalog lists it. */
export function runtimeEnvironment(
  id: string,
  runtimeId: string,
  pairingRevision: number
): PublicKnownRuntimeEnvironment {
  return publicRuntimeEnvironment({ id, runtimeId, pairingRevision })
}

export type FakeLayoutStream = {
  target: RuntimeClientTarget
  onFrame: (frame: WorkspaceLayoutChangeFrame) => void
  onStatus: (status: RuntimeLayoutStreamStatus) => void
  onPosition: ((seq: number) => void) | undefined
  close: () => void
  closed: boolean
}

export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** What a reattach or an emptied workspace would change: tab ids, groups and pane bindings. */
export function treeOf(state: AppState, key: string) {
  const tabIds = (state.tabsByWorktree[key] ?? []).map((tab) => tab.id)
  return {
    tabIds,
    unifiedIds: (state.unifiedTabsByWorktree[key] ?? []).map((tab) => tab.id),
    groups: (state.groupsByWorktree[key] ?? []).map((group) => [group.id, group.tabOrder]),
    bindings: Object.fromEntries(
      tabIds.map((id) => [id, state.terminalLayoutsByTabId[id]?.ptyIdsByLeafId])
    )
  }
}

export type Server = {
  environmentId: string
  runtimeId: string
  pairingRevision?: number
  capable: boolean
  /** Paired still, but the host's own verdict is that the pairing is over. */
  disconnected?: boolean
  /** Also serves `layout.reopenHeldPanes`. */
  reopensHeldPanes?: boolean
}

export const CAPABLE: Server = { environmentId: ENV, runtimeId: 'runtime-1', capable: true }

/** ENV's one workspace as the server publishes it, bound to its own `server-pty-1`. */
export const SERVER_LAYOUT = serverLayout([
  serverTerminalTab('host-tab-1', LEAF_ID, 'server-pty-1')
])

export type TestStore = ReturnType<typeof createTestStore>

/** A sender's opening snapshot with the stream epoch its records frames carry. */
export function senderSnapshot(
  sender: {
    snapshot: (layouts: Record<string, PublishedWorkspaceLayout>, seq?: number) => unknown
  },
  layouts: Record<string, PublishedWorkspaceLayout>,
  seq: number
): WorkspaceLayoutChangeFrame {
  sender.snapshot(layouts, seq)
  return {
    type: 'snapshot',
    workspaces: Object.entries(layouts).map(([key, layout]) => ({ key, layout })),
    seq,
    epoch: 'main-epoch'
  }
}
