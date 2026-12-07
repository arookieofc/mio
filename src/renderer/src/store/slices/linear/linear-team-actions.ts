import type { LinearTeam } from '../../../../../shared/linear/workspace-types'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearListTeams } from '@/runtime/linear/runtime-linear-project-client'
import {
  evictStaleEntries,
  getSelectedWorkspaceId,
  isFresh,
  linearTeamsCacheKey,
  TEAM_CACHE_TTL
} from './linear-cache'
import { inflightTeamRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearTeamActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'getCachedLinearTeams' | 'listLinearTeams'> {
  return {
    getCachedLinearTeams: (workspaceId, options) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const key = linearTeamsCacheKey(workspaceId ?? getSelectedWorkspaceId(get().linearStatus))
      return get().linearTeamCache[scopedLinearCacheKey(scope, key)]?.data ?? null
    },

    listLinearTeams: async (workspaceId, options?: LinearFetchOptions) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
      const cacheKey = scopedLinearCacheKey(scope, linearTeamsCacheKey(resolvedWorkspaceId))
      const cached = get().linearTeamCache[cacheKey]
      if (!options?.force && isFresh(cached, TEAM_CACHE_TTL)) {
        return cached.data ?? []
      }

      return runLinearMetadataRead<LinearTeam[]>({
        operation: 'listLinearTeams',
        get,
        scope,
        cacheKey,
        workspaceId: resolvedWorkspaceId,
        requests: inflightTeamRequests,
        force: options?.force,
        deferAuthRefreshToFinally: true,
        dispatch: () => linearListTeams(scope.settings, resolvedWorkspaceId),
        publish: (data) =>
          set((state) => ({
            linearTeamCache: evictStaleEntries({
              ...state.linearTeamCache,
              [cacheKey]: { data, fetchedAt: Date.now() }
            })
          })),
        fallback: (_error, authFailure) =>
          authFailure ? [] : (get().linearTeamCache[cacheKey]?.data ?? [])
      })
    }
  }
}
