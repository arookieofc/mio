import type { LinearProjectSummary } from '../../../../../shared/linear/project-types'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { linearListCustomViewProjects } from '@/runtime/linear/runtime-linear-project-client'
import {
  collectionWithWorkspaceError,
  emptyLinearCollection,
  evictStaleEntries,
  isFresh,
  linearCollectionCacheKey
} from './linear-cache'
import { inflightCustomViewProjectRequests } from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { runLinearMetadataRead } from './linear-metadata-read'

export function createLinearCustomViewProjectActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'listLinearCustomViewProjects'> {
  return {
    listLinearCustomViewProjects: async (
      viewId,
      workspaceId,
      limit = 20,
      options?: LinearFetchOptions
    ) => {
      const scope = getLinearReadScope(get().settings, options?.sourceContext)
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(workspaceId, 'custom-view-projects', viewId, limit)
      )
      const cached = get().linearCustomViewProjectCache[cacheKey]
      if (!options?.force && isFresh(cached)) {
        return cached.data ?? emptyLinearCollection<LinearProjectSummary>()
      }

      return runLinearMetadataRead({
        operation: 'listLinearCustomViewProjects',
        get,
        scope,
        cacheKey,
        workspaceId,
        requests: inflightCustomViewProjectRequests,
        force: options?.force,
        dispatch: () =>
          linearListCustomViewProjects(scope.settings, viewId, limit, workspaceId, {
            force: options?.force
          }),
        publish: (result) =>
          set((state) => ({
            linearCustomViewProjectCache: evictStaleEntries({
              ...state.linearCustomViewProjectCache,
              [cacheKey]: { data: result, fetchedAt: Date.now() }
            })
          })),
        fallback: (error) =>
          collectionWithWorkspaceError(
            get().linearCustomViewProjectCache[cacheKey]?.data ??
              emptyLinearCollection<LinearProjectSummary>(),
            workspaceId,
            error
          )
      })
    }
  }
}
