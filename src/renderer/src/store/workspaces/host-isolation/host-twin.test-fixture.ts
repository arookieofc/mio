/** Seed same-ID repo/folder twins on two hosts with live/dormant shells, dirty drafts and sleeping agents. Raw-ID buckets are shared; host-twin-state-projection.test-fixture.ts attributes survivors. */
import type { createTestStore } from '../../testing/app-store-test-fixture'
import type { HugeRepoWarningProbe } from '@/lib/source-control/warnings/source-control-huge-repo-warning-dismissals'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'

export type HostTwinKind =
  | 'local+ssh'
  | 'local+runtime'
  | 'folder local+ssh'
  // One unstamped folder row whose project group both hosts publish.
  | 'folder group local+ssh'

/** What one host owns in the fixture; everything else in a shared bucket is the other host's or shared. */
export type HostTwinSide = {
  hostId: ExecutionHostId
  terminalTabId: string
  ptyId: string
  fileId: string
  paneKey: string
}

export type HostTwinFixture = {
  kind: HostTwinKind
  store: ReturnType<typeof createTestStore>
  /** Repo id, or the folder workspace id for folder twins. */
  projectId: string
  /** The key both twins' tabs live under: the worktree id or the folder workspace key. */
  workspaceKey: string
  local: HostTwinSide
  remote: HostTwinSide
  /** A tab with no PTY: no evidence names its host, so it is kept while either twin survives. */
  dormantTabId: string
  hugeRepoWarningProbe: HugeRepoWarningProbe
}
