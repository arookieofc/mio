import { isIntegrationCredentialDecryptionError } from '../../../../../shared/secure-storage/integration-credential-errors'
import type {
  LinearCollectionResult,
  LinearWorkspaceSelection
} from '../../../../../shared/linear/workspace-types'
import type { CacheEntry } from '../../github/cache/cache-model'
import type {
  LinearFetchOptions,
  LinearSlice,
  LinearSliceGet,
  LinearSliceSet
} from './linear-slice-contract'
import {
  collectionWithWorkspaceError,
  emptyLinearCollection,
  evictStaleEntries,
  isFresh,
  looksLikeAuthError,
  shouldRefreshStatusAfterRead
} from './linear-cache'
import {
  getLinearCacheGeneration,
  getLinearMutationGeneration,
  type InflightLinearMetadataRequest
} from './linear-slice-request-state'
import type { LinearReadScope } from './linear-slice-scope'

type LinearMetadataRead<T> = {
  operation: string
  get: LinearSliceGet
  scope: LinearReadScope
  cacheKey: string
  workspaceId: LinearWorkspaceSelection | null | undefined
  requests: Map<string, InflightLinearMetadataRequest<T>>
  force?: boolean
  deferAuthRefreshToFinally?: boolean
  dispatch: () => Promise<T>
  publish: (data: T) => void
  fallback: (error: unknown, authFailure: boolean) => T
}

export function runLinearDetailRead<T>(
  args: Omit<LinearMetadataRead<T | null>, 'force' | 'publish' | 'fallback'> & {
    set: LinearSliceSet
    cacheName: 'linearProjectDetailCache' | 'linearCustomViewDetailCache'
    readCache: (state: LinearSlice) => Record<string, CacheEntry<T>>
    options?: LinearFetchOptions
  }
): T | null | Promise<T | null> {
  const { get, set, cacheKey, cacheName, readCache, options } = args
  const cached = readCache(get())[cacheKey]
  if (!options?.force && isFresh(cached)) {
    return cached.data
  }

  return runLinearMetadataRead({
    ...args,
    force: options?.force,
    publish: (data) =>
      set((state) => ({
        [cacheName]: evictStaleEntries({
          ...readCache(state),
          [cacheKey]: { data, fetchedAt: Date.now() }
        })
      })),
    fallback: (error) => {
      const cached = options?.force ? undefined : readCache(get())[cacheKey]
      if (cached) {
        return cached.data
      }
      throw error
    }
  })
}

export function runLinearCollectionRead<T>(
  args: Omit<LinearMetadataRead<LinearCollectionResult<T>>, 'force' | 'publish' | 'fallback'> & {
    set: LinearSliceSet
    cacheName: 'linearProjectCache' | 'linearCustomViewCache' | 'linearCustomViewProjectCache'
    readCache: (state: LinearSlice) => Record<string, CacheEntry<LinearCollectionResult<T>>>
    errorWorkspaceId: string
    options?: LinearFetchOptions
  }
): LinearCollectionResult<T> | Promise<LinearCollectionResult<T>> {
  const { get, set, cacheKey, cacheName, readCache, errorWorkspaceId, options } = args
  const cached = readCache(get())[cacheKey]
  if (!options?.force && isFresh(cached)) {
    return cached.data ?? emptyLinearCollection<T>()
  }

  return runLinearMetadataRead({
    ...args,
    force: options?.force,
    publish: (result) =>
      set((state) => ({
        [cacheName]: evictStaleEntries({
          ...readCache(state),
          [cacheKey]: { data: result, fetchedAt: Date.now() }
        })
      })),
    fallback: (error) =>
      collectionWithWorkspaceError(
        readCache(get())[cacheKey]?.data ?? emptyLinearCollection<T>(),
        errorWorkspaceId,
        error
      )
  })
}

export function runLinearMetadataRead<T>(args: LinearMetadataRead<T>): Promise<T> {
  const { get, scope, cacheKey, requests, workspaceId } = args
  const inflight = requests.get(cacheKey)
  if (
    inflight &&
    inflight.contextKey === scope.contextKey &&
    inflight.mutationGeneration === getLinearMutationGeneration() &&
    !args.force
  ) {
    return inflight.promise
  }

  let entry: InflightLinearMetadataRequest<T>
  const generation = getLinearCacheGeneration()
  const mutationGeneration = getLinearMutationGeneration()
  const canWrite = (): boolean => scope.canWrite(generation, mutationGeneration, get().settings)
  const promise = args
    .dispatch()
    .then((data) => {
      if (requests.get(cacheKey) === entry && canWrite()) {
        args.publish(data)
      }
      return data
    })
    .catch((error) => {
      console.warn(`[linear] ${args.operation} failed:`, error)
      const authFailure =
        (isIntegrationCredentialDecryptionError(error) || looksLikeAuthError(error)) && canWrite()
      if (
        authFailure &&
        (!args.deferAuthRefreshToFinally ||
          !shouldRefreshStatusAfterRead(workspaceId, get().linearStatus))
      ) {
        void get().checkLinearConnection(true)
      }
      return args.fallback(error, authFailure)
    })
    .finally(() => {
      if (requests.get(cacheKey) === entry) {
        requests.delete(cacheKey)
      }
      if (shouldRefreshStatusAfterRead(workspaceId, get().linearStatus) && canWrite()) {
        void get().checkLinearConnection(true)
      }
    })

  entry = { promise, generation, contextKey: scope.contextKey, mutationGeneration }
  requests.set(cacheKey, entry)
  return promise
}
