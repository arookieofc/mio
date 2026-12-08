import {
  linearGetCustomView,
  linearGetProject
} from '@/runtime/linear/runtime-linear-project-client'
import { linearCollectionCacheKey } from './linear-cache'
import { runLinearDetailRead } from './linear-metadata-read'
import type { LinearSlice, LinearSliceGet, LinearSliceSet } from './linear-slice-contract'
import {
  inflightCustomViewDetailRequests,
  inflightProjectDetailRequests
} from './linear-slice-request-state'
import { scopedLinearCacheKey, type ResolveLinearReadScope } from './linear-slice-scope'

export function createLinearProjectAndViewDetailActions(
  set: LinearSliceSet,
  get: LinearSliceGet,
  resolveScope: ResolveLinearReadScope
): Pick<LinearSlice, 'fetchLinearProject' | 'fetchLinearCustomView'> {
  return {
    fetchLinearProject: async (id, workspaceId, options) => {
      const scope = resolveScope(options?.sourceContext)
      return runLinearDetailRead({
        operation: 'fetchLinearProject',
        set,
        get,
        scope,
        cacheKey: scopedLinearCacheKey(
          scope,
          linearCollectionCacheKey(workspaceId, 'project-detail', id)
        ),
        workspaceId,
        requests: inflightProjectDetailRequests,
        cacheName: 'linearProjectDetailCache',
        readCache: (state) => state.linearProjectDetailCache,
        options,
        dispatch: () => linearGetProject(scope.settings, id, workspaceId, { force: options?.force })
      })
    },
    fetchLinearCustomView: async (viewId, workspaceId, model, options) => {
      const scope = resolveScope(options?.sourceContext)
      return runLinearDetailRead({
        operation: 'fetchLinearCustomView',
        set,
        get,
        scope,
        cacheKey: scopedLinearCacheKey(
          scope,
          linearCollectionCacheKey(workspaceId, 'custom-view-detail', model, viewId)
        ),
        workspaceId,
        requests: inflightCustomViewDetailRequests,
        cacheName: 'linearCustomViewDetailCache',
        readCache: (state) => state.linearCustomViewDetailCache,
        options,
        dispatch: () =>
          linearGetCustomView(scope.settings, viewId, model, workspaceId, { force: options?.force })
      })
    }
  }
}
