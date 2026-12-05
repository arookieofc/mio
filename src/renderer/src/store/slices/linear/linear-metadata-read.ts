import { isIntegrationCredentialDecryptionError } from '../../../../../shared/secure-storage/integration-credential-errors'
import type { LinearWorkspaceSelection } from '../../../../../shared/linear/workspace-types'
import type { LinearSliceGet } from './linear-slice-contract'
import { looksLikeAuthError, shouldRefreshStatusAfterRead } from './linear-cache'
import {
  getLinearCacheGeneration,
  getLinearMutationGeneration,
  type InflightLinearMetadataRequest
} from './linear-slice-request-state'
import { canWriteLinearReadResult, type LinearReadScope } from './linear-slice-scope'

export function runLinearMetadataRead<T>(args: {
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
}): Promise<T> {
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
  const canWrite = (): boolean =>
    canWriteLinearReadResult(
      scope.contextKey,
      generation,
      mutationGeneration,
      get().settings,
      scope.explicitSource
    )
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
