import type { LinearCustomViewModel } from '../../../../../shared/linear/project-types'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearGetCustomView } from '@/runtime/linear/runtime-linear-project-client'
import { evictStaleEntries, isFresh, linearCollectionCacheKey } from './linear-cache'
import { inflightCustomViewDetailRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearCustomViewDetailActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'fetchLinearCustomView'> {
  return {
    fetchLinearCustomView: async (
      viewId,
      workspaceId,
      model: LinearCustomViewModel,
      options?: LinearFetchOptions
    ) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(workspaceId, 'custom-view-detail', model, viewId)
      )
      const cached = get().linearCustomViewDetailCache[cacheKey]
      if (!options?.force && isFresh(cached)) {
        return cached.data
      }

      return runLinearMetadataRead({
        operation: 'fetchLinearCustomView',
        get,
        scope,
        cacheKey,
        workspaceId,
        requests: inflightCustomViewDetailRequests,
        force: options?.force,
        dispatch: () =>
          linearGetCustomView(scope.settings, viewId, model, workspaceId, {
            force: options?.force
          }),
        publish: (view) =>
          set((state) => ({
            linearCustomViewDetailCache: evictStaleEntries({
              ...state.linearCustomViewDetailCache,
              [cacheKey]: { data: view, fetchedAt: Date.now() }
            })
          })),
        fallback: (error) => {
          const cached = options?.force ? undefined : get().linearCustomViewDetailCache[cacheKey]
          if (cached) {
            return cached.data
          }
          throw error
        }
      })
    }
  }
}
