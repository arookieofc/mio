import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import { clampLinearIssueListLimit } from '../../../../../shared/linear/issue-read-limits'
import {
  linearListCustomViewIssues,
  linearListProjectIssues
} from '@/runtime/linear/runtime-linear-project-client'
import {
  collectionWithWorkspaceError,
  emptyLinearCollection,
  evictStaleEntries,
  largestCachedCollectionBelowLimit,
  linearCollectionCacheKey
} from './linear-cache'
import {
  inflightCustomViewIssueRequests,
  inflightProjectIssueRequests
} from './linear-slice-request-state'
import { getLinearReadScope, scopedLinearCacheKey } from './linear-slice-scope'
import { openStoreLinearIssueRead } from './linear-issue-read-actions'

type EntityIssueMode = 'project-issues' | 'custom-view-issues'

function listEntityIssues(mode: EntityIssueMode, set: LinearSliceSet, get: LinearSliceGet) {
  const project = mode === 'project-issues'
  const cacheKey = project ? 'linearProjectIssueCache' : 'linearCustomViewIssueCache'
  const requests = project ? inflightProjectIssueRequests : inflightCustomViewIssueRequests
  const read = project ? linearListProjectIssues : linearListCustomViewIssues
  const operation = project ? 'listLinearProjectIssues' : 'listLinearCustomViewIssues'

  return (
    id: string,
    workspaceId: string,
    limit = 20,
    options?: LinearFetchOptions
  ): ReturnType<LinearSlice['listLinearProjectIssues']> => {
    const scope = getLinearReadScope(get().settings, options?.sourceContext)
    const effectiveLimit = clampLinearIssueListLimit(limit)
    const key = scopedLinearCacheKey(
      scope,
      linearCollectionCacheKey(workspaceId, mode, id, effectiveLimit)
    )
    return openStoreLinearIssueRead({
      set,
      scope,
      key,
      workspaceId,
      get,
      force: options?.force,
      requests,
      cached: get()[cacheKey][key],
      dispatch: (force) =>
        read(scope.settings, id, effectiveLimit, workspaceId, {
          force: force || options?.force
        }).catch((error: unknown) => {
          console.warn(`[linear] ${operation} failed:`, error)
          const fallback =
            get()[cacheKey][key]?.data ??
            largestCachedCollectionBelowLimit(
              get()[cacheKey],
              workspaceId,
              mode,
              id,
              effectiveLimit,
              scope.cachePrefix
            ) ??
            emptyLinearCollection()
          return collectionWithWorkspaceError(fallback, workspaceId, error)
        }),
      publish: (data) =>
        set((state) => ({
          [cacheKey]: evictStaleEntries({
            ...state[cacheKey],
            [key]: { data, fetchedAt: data.errors?.length ? 0 : Date.now() }
          })
        }))
    })
  }
}

export function createLinearProjectIssueActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'listLinearProjectIssues'> {
  return { listLinearProjectIssues: listEntityIssues('project-issues', set, get) }
}

export function createLinearCustomViewIssueActions(
  set: LinearSliceSet,
  get: LinearSliceGet
): Pick<LinearSlice, 'listLinearCustomViewIssues'> {
  return { listLinearCustomViewIssues: listEntityIssues('custom-view-issues', set, get) }
}
