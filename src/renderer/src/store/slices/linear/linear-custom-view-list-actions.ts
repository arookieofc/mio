import type {
  LinearCustomViewModel,
  LinearCustomViewSummary
} from '../../../../../shared/linear/project-types'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearListCustomViews } from '@/runtime/linear/runtime-linear-project-client'
import {
  collectionWithWorkspaceError,
  emptyLinearCollection,
  evictStaleEntries,
  getSelectedWorkspaceId,
  isFresh,
  linearCollectionCacheKey
} from './linear-cache'
import { inflightCustomViewRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearCustomViewListActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'getCachedLinearCustomViews' | 'listLinearCustomViews'> {
  return {
    getCachedLinearCustomViews: (model, limit = 20, workspaceId, options) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
      const cacheKey = linearCollectionCacheKey(resolvedWorkspaceId, 'custom-views', model, limit)
      return get().linearCustomViewCache[scopedLinearCacheKey(scope, cacheKey)]?.data ?? null
    },

    listLinearCustomViews: async (
      model: LinearCustomViewModel,
      limit = 20,
      workspaceId,
      options?: LinearFetchOptions
    ) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(resolvedWorkspaceId, 'custom-views', model, limit)
      )
      const cached = get().linearCustomViewCache[cacheKey]
      if (!options?.force && isFresh(cached)) {
        return cached.data ?? emptyLinearCollection<LinearCustomViewSummary>()
      }

      return runLinearMetadataRead({
        operation: 'listLinearCustomViews',
        get,
        scope,
        cacheKey,
        workspaceId: resolvedWorkspaceId,
        requests: inflightCustomViewRequests,
        force: options?.force,
        dispatch: () =>
          linearListCustomViews(scope.settings, model, limit, resolvedWorkspaceId, {
            force: options?.force
          }),
        publish: (result) =>
          set((state) => ({
            linearCustomViewCache: evictStaleEntries({
              ...state.linearCustomViewCache,
              [cacheKey]: { data: result, fetchedAt: Date.now() }
            })
          })),
        fallback: (error) =>
          collectionWithWorkspaceError(
            get().linearCustomViewCache[cacheKey]?.data ??
              emptyLinearCollection<LinearCustomViewSummary>(),
            resolvedWorkspaceId ?? 'default',
            error
          )
      })
    }
  }
}
