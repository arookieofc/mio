import { useCallback, useEffect, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieRequestEntry,
  MagpieRequestWindow,
  MagpieRequestsResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const REQUEST_LIMIT = 50

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

export function useMagpieRequestsData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  liveRefresh: boolean,
  liveTick: number
) {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const [window, setWindow] = useState<MagpieRequestWindow>('1h')
  const [requests, setRequests] = useState<MagpieRequestEntry[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [localRefreshNonce, setLocalRefreshNonce] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    void callRuntimeRpc<MagpieRequestsResponse>(
      buildTarget(environmentId),
      'magpie.requests',
      { window, limit: REQUEST_LIMIT },
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setRequests(res.requests)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce, localRefreshNonce, window])

  useEffect(() => {
    if (!liveRefresh || liveTick === 0) {
      return
    }
    const controller = new AbortController()
    void callRuntimeRpc<MagpieRequestsResponse>(
      buildTarget(environmentId),
      'magpie.requests',
      { window, limit: REQUEST_LIMIT },
      { signal: controller.signal, background: true }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setRequests(res.requests)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [environmentId, liveRefresh, liveTick, window])

  const refreshRequests = useCallback(() => {
    setLocalRefreshNonce((value) => value + 1)
  }, [])

  return {
    window,
    setWindow,
    requests,
    requestsLoading: loading,
    requestsError: error,
    refreshRequests
  }
}
