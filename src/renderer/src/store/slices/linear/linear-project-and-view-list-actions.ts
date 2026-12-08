import {
  linearListCustomViews,
  linearListCustomViewProjects,
  linearListProjects
} from '@/runtime/linear/runtime-linear-project-client'
import type { LinearWorkspaceSelection } from '../../../../../shared/linear/workspace-types'
import { getSelectedWorkspaceId, linearCollectionCacheKey } from './linear-cache'
import { runLinearCollectionRead } from './linear-metadata-read'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import {
  inflightCustomViewProjectRequests,
  inflightCustomViewRequests,
  inflightProjectRequests
} from './linear-slice-request-state'
import { scopedLinearCacheKey, type ResolveLinearReadScope } from './linear-slice-scope'

export function createLinearProjectAndViewListActions(
  set: LinearSliceSet,
  get: LinearSliceGet,
  resolveScope: ResolveLinearReadScope
): Pick<
  LinearSlice,
  | 'getCachedLinearProjects'
  | 'listLinearProjects'
  | 'getCachedLinearCustomViews'
  | 'listLinearCustomViews'
  | 'listLinearCustomViewProjects'
> {
  function collectionScope(
    workspaceId: LinearWorkspaceSelection | null | undefined,
    options: Pick<LinearFetchOptions, 'sourceContext'> | undefined,
    mode: 'projects' | 'custom-views',
    filter: string | undefined,
    limit: number
  ) {
    const scope = resolveScope(options?.sourceContext)
    const resolvedWorkspaceId = workspaceId ?? getSelectedWorkspaceId(get().linearStatus)
    const cacheKey = scopedLinearCacheKey(
      scope,
      linearCollectionCacheKey(resolvedWorkspaceId, mode, filter, limit)
    )
    return { scope, resolvedWorkspaceId, cacheKey }
  }

  return {
    getCachedLinearProjects: (query, limit = 20, workspaceId, options) => {
      const { cacheKey } = collectionScope(workspaceId, options, 'projects', query?.trim(), limit)
      return get().linearProjectCache[cacheKey]?.data ?? null
    },
    listLinearProjects: async (query, limit = 20, workspaceId, options) => {
      const trimmed = query?.trim() || undefined
      const { scope, resolvedWorkspaceId, cacheKey } = collectionScope(
        workspaceId,
        options,
        'projects',
        trimmed,
        limit
      )
      return runLinearCollectionRead({
        operation: 'listLinearProjects',
        set,
        get,
        scope,
        cacheKey,
        workspaceId: resolvedWorkspaceId,
        requests: inflightProjectRequests,
        options,
        cacheName: 'linearProjectCache',
        readCache: (state) => state.linearProjectCache,
        errorWorkspaceId: resolvedWorkspaceId ?? 'default',
        dispatch: () =>
          linearListProjects(scope.settings, trimmed, limit, resolvedWorkspaceId, {
            force: options?.force
          })
      })
    },
    getCachedLinearCustomViews: (model, limit = 20, workspaceId, options) => {
      const { cacheKey } = collectionScope(workspaceId, options, 'custom-views', model, limit)
      return get().linearCustomViewCache[cacheKey]?.data ?? null
    },
    listLinearCustomViews: async (model, limit = 20, workspaceId, options) => {
      const { scope, resolvedWorkspaceId, cacheKey } = collectionScope(
        workspaceId,
        options,
        'custom-views',
        model,
        limit
      )
      return runLinearCollectionRead({
        operation: 'listLinearCustomViews',
        set,
        get,
        scope,
        cacheKey,
        workspaceId: resolvedWorkspaceId,
        requests: inflightCustomViewRequests,
        options,
        cacheName: 'linearCustomViewCache',
        readCache: (state) => state.linearCustomViewCache,
        errorWorkspaceId: resolvedWorkspaceId ?? 'default',
        dispatch: () =>
          linearListCustomViews(scope.settings, model, limit, resolvedWorkspaceId, {
            force: options?.force
          })
      })
    },
    listLinearCustomViewProjects: async (viewId, workspaceId, limit = 20, options) => {
      const scope = resolveScope(options?.sourceContext)
      const cacheKey = scopedLinearCacheKey(
        scope,
        linearCollectionCacheKey(workspaceId, 'custom-view-projects', viewId, limit)
      )
      return runLinearCollectionRead({
        operation: 'listLinearCustomViewProjects',
        set,
        get,
        scope,
        cacheKey,
        workspaceId,
        requests: inflightCustomViewProjectRequests,
        options,
        cacheName: 'linearCustomViewProjectCache',
        readCache: (state) => state.linearCustomViewProjectCache,
        errorWorkspaceId: workspaceId,
        dispatch: () =>
          linearListCustomViewProjects(scope.settings, viewId, limit, workspaceId, {
            force: options?.force
          })
      })
    }
  }
}
