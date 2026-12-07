import type { LinearProjectSummary } from '../../../../../shared/linear/project-types'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearListProjects } from '@/runtime/linear/runtime-linear-project-client'
import {
  collectionWithWorkspaceError,
  emptyLinearCollection,
  evictStaleEntries,
  getSelectedWorkspaceId,
  isFresh,
  linearCollectionCacheKey
} from './linear-cache'
import { inflightProjectRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearProjectListActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'getCachedLinearProjects' | 'listLinearProjects'> {
  return {
    getCachedLinearProjects: (query, limit = 20, workspaceId, options) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
      const cacheKey = linearCollectionCacheKey(
        resolvedWorkspaceId,
        'projects',
        query?.trim(),
        limit
      )
      return get().linearProjectCache[scopedLinearCacheKey(scope, cacheKey)]?.data ?? null
    },

    listLinearProjects: async (query, limit = 20, workspaceId, options?: LinearFetchOptions) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
      const trimmed = query?.trim() || undefined
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(resolvedWorkspaceId, 'projects', trimmed, limit)
      )
      const cached = get().linearProjectCache[cacheKey]
      if (!options?.force && isFresh(cached)) {
        return cached.data ?? emptyLinearCollection<LinearProjectSummary>()
      }

      return runLinearMetadataRead({
        operation: 'listLinearProjects',
        get,
        scope,
        cacheKey,
        workspaceId: resolvedWorkspaceId,
        requests: inflightProjectRequests,
        force: options?.force,
        dispatch: () =>
          linearListProjects(scope.settings, trimmed, limit, resolvedWorkspaceId, {
            force: options?.force
          }),
        publish: (result) =>
          set((state) => ({
            linearProjectCache: evictStaleEntries({
              ...state.linearProjectCache,
              [cacheKey]: { data: result, fetchedAt: Date.now() }
            })
          })),
        fallback: (error) =>
          collectionWithWorkspaceError(
            get().linearProjectCache[cacheKey]?.data ??
              emptyLinearCollection<LinearProjectSummary>(),
            resolvedWorkspaceId ?? 'default',
            error
          )
      })
    }
  }
}
