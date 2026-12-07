// Main and renderer must share workspace validity or load will resurrect layouts one side discarded.

import { FLOATING_TERMINAL_WORKTREE_ID } from '../../../shared/workspace/identity/floating-workspace-id'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import type { PersistedState } from '../../../shared/mio-profiles/persisted-state-types'
import type { WorkspaceSessionState } from '../../../shared/workspace-session/workspace-session-state-types'
import { parseWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import {
  buildValidWorktreeIdsForSessionHydration,
  collectPersistedWorktreeIdsForSessionHydration
} from '../../../shared/worktree/catalog/degraded-repo-worktree-validity'
import { getRepoIdFromWorktreeId } from '../../../shared/worktree/id'
import {
  hostWorktreeTarget,
  type HostWorktreeTarget
} from '../../../shared/worktree/host-qualified-identity'

type WorkspaceValidityCatalog = Parameters<typeof buildValidWorktreeIdsForSessionHydration>[0]

type PurgeStore = {
  getRepos(): readonly { id: string }[]
  getWorkspaceSession(hostId?: string | null): WorkspaceSessionState
  getWorkspaceSessionHostIds(): ExecutionHostId[]
  removeWorkspaceSessionStateForWorktree(target: HostWorktreeTarget): void
}

const ownedByPairedHost = (hostId: string | null | undefined): boolean =>
  parseExecutionHostId(hostId)?.kind === 'runtime'

/** Match hydration: floating and folder workspaces always survive. */
function invalidWorkspaceKeys(
  session: WorkspaceSessionState,
  catalog: WorkspaceValidityCatalog,
  inScope: (key: string) => boolean
): string[] {
  const persisted = [...collectPersistedWorktreeIdsForSessionHydration(session)].filter(
    (key) =>
      inScope(key) &&
      key !== FLOATING_TERMINAL_WORKTREE_ID &&
      parseWorkspaceKey(key)?.type !== 'folder'
  )
  const valid = buildValidWorktreeIdsForSessionHydration(catalog, persisted)
  return persisted.filter((key) => !valid.has(key))
}

function dropInvalidWorkspaces(
  store: PurgeStore,
  catalog: WorkspaceValidityCatalog,
  inScope: (key: string) => boolean = () => true
): void {
  for (const hostId of store.getWorkspaceSessionHostIds()) {
    // A missing paired-host catalog cannot prove its workspaces invalid.
    if (ownedByPairedHost(hostId)) {
      continue
    }
    for (const key of invalidWorkspaceKeys(store.getWorkspaceSession(hostId), catalog, inScope)) {
      store.removeWorkspaceSessionStateForWorktree(hostWorktreeTarget({ id: key, hostId }))
    }
  }
}

/** Before listing, purge only unregistered repos; paired-host and staged-migration repos still count. */
export function dropInvalidWorkspaceLayoutsAtLoad(store: PurgeStore, state: PersistedState): void {
  const repoIds = new Set(store.getRepos().map((repo) => repo.id))
  for (const staged of state.miodMigrationStagedCatalogs ?? []) {
    for (const repo of staged.manifest.payload.repositories) {
      repoIds.add(repo.id)
    }
  }
  for (const [worktreeId, meta] of Object.entries(state.worktreeMeta)) {
    if (ownedByPairedHost(meta.hostId)) {
      repoIds.add(getRepoIdFromWorktreeId(worktreeId))
    }
  }
  for (const [hostId, session] of Object.entries(state.workspaceSessionsByHostId ?? {})) {
    if (session && ownedByPairedHost(hostId)) {
      for (const key of collectPersistedWorktreeIdsForSessionHydration(session)) {
        repoIds.add(getRepoIdFromWorktreeId(key))
      }
    }
  }
  dropInvalidWorkspaces(store, {
    repos: [...repoIds].map((id) => ({ id })),
    worktreesByRepo: {}
  })
}
