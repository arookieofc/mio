import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearGetProject } from '@/runtime/linear/runtime-linear-project-client'
import { evictStaleEntries, isFresh, linearCollectionCacheKey } from './linear-cache'
import { inflightProjectDetailRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearProjectDetailActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'fetchLinearProject'> {
  return {
    fetchLinearProject: async (id, workspaceId, options?: LinearFetchOptions) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(workspaceId, 'project-detail', id)
      )
      const cached = get().linearProjectDetailCache[cacheKey]
      if (!options?.force && isFresh(cached)) {
        return cached.data
      }

      return runLinearMetadataRead({
        operation: 'fetchLinearProject',
        get,
        scope,
        cacheKey,
        workspaceId,
        requests: inflightProjectDetailRequests,
        force: options?.force,
        dispatch: () =>
          linearGetProject(scope.settings, id, workspaceId, { force: options?.force }),
        publish: (project) =>
          set((state) => ({
            linearProjectDetailCache: evictStaleEntries({
              ...state.linearProjectDetailCache,
              [cacheKey]: { data: project, fetchedAt: Date.now() }
            })
          })),
        fallback: (error) => {
          const cached = options?.force ? undefined : get().linearProjectDetailCache[cacheKey]
          if (cached) {
            return cached.data
          }
          throw error
        }
      })
    }
  }
}
