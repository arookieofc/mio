import { useEffect, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieLogsResponse,
  MagpieProvidersResponse,
  MagpieSessionsResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

type SliceState<T> = {
  value: T | null
  loading: boolean
  error: string | null
}

function useMagpieSlice<T>(
  environmentId: string | null,
  refreshNonce: number,
  method: string,
  params: Record<string, unknown>
): SliceState<T> {
  const [state, setState] = useState<SliceState<T>>({ value: null, loading: false, error: null })
  useEffect(() => {
    const controller = new AbortController()
    setState((prev) => ({ ...prev, loading: true, error: null }))
    void callRuntimeRpc<T>(buildTarget(environmentId), method, params, {
      signal: controller.signal
    })
      .then((value) => {
        if (!controller.signal.aborted) {
          setState({ value, loading: false, error: null })
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(cause) }))
        }
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [environmentId, refreshNonce])
  return state
}

export function useMagpieProvidersData(target: RuntimeClientTarget, refreshNonce: number) {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const slice = useMagpieSlice<MagpieProvidersResponse>(
    environmentId,
    refreshNonce,
    'magpie.providers',
    {}
  )
  return {
    providers: slice.value?.providers ?? null,
    providersLoading: slice.loading,
    providersError: slice.error
  }
}

export function useMagpieSessionsData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  days: number
): {
  sessions: MagpieSessionsResponse | null
  sessionsLoading: boolean
  sessionsError: string | null
} {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const [state, setState] = useState<SliceState<MagpieSessionsResponse>>({
    value: null,
    loading: false,
    error: null
  })
  useEffect(() => {
    const controller = new AbortController()
    setState((prev) => ({ ...prev, loading: true, error: null }))
    void callRuntimeRpc<MagpieSessionsResponse>(
      buildTarget(environmentId),
      'magpie.sessions',
      { days },
      { signal: controller.signal }
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setState({ value, loading: false, error: null })
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(cause) }))
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce, days])
  return {
    sessions: state.value,
    sessionsLoading: state.loading,
    sessionsError: state.error
  }
}

export function useMagpieLogsData(target: RuntimeClientTarget, refreshNonce: number) {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const [state, setState] = useState<SliceState<string[]>>({
    value: null,
    loading: false,
    error: null
  })
  const [logsRefreshNonce, setLogsRefreshNonce] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState((prev) => ({ ...prev, loading: true, error: null }))
    void callRuntimeRpc<MagpieLogsResponse>(
      buildTarget(environmentId),
      'magpie.logs',
      { lines: 50 },
      { signal: controller.signal }
    )
      .then((value) => {
        if (!controller.signal.aborted) {
          setState({ value: value.lines, loading: false, error: null })
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(cause) }))
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce, logsRefreshNonce])
  return {
    logs: state.value,
    logsLoading: state.loading,
    logsError: state.error,
    refreshLogs: () => setLogsRefreshNonce((value) => value + 1)
  }
}
