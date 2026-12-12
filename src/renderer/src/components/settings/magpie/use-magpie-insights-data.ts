import { useEffect, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'
import type {
  MagpieLogStreamEvent,
  MagpieLogsResponse,
  MagpieSessionsResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const MAX_TAIL_LINES = 500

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

function parseLogStreamEvent(raw: unknown): MagpieLogStreamEvent | null {
  if (typeof raw !== 'object' || raw === null || !('type' in raw)) {
    return null
  }
  const type = raw.type
  if (type === 'ready' || type === 'end') {
    return { type }
  }
  if (
    type === 'lines' &&
    'lines' in raw &&
    Array.isArray(raw.lines) &&
    raw.lines.every((line): line is string => typeof line === 'string')
  ) {
    return { type: 'lines', lines: raw.lines }
  }
  if (type === 'error' && 'message' in raw && typeof raw.message === 'string') {
    return { type: 'error', message: raw.message }
  }
  return null
}

export function useMagpieLogsData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  options: { isOpen: boolean; liveTail: boolean }
) {
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const [state, setState] = useState<SliceState<string[]>>({
    value: null,
    loading: false,
    error: null
  })
  const [streamConnected, setStreamConnected] = useState(false)
  const [logsRefreshNonce, setLogsRefreshNonce] = useState(0)

  const streaming = options.isOpen && options.liveTail

  useEffect(() => {
    if (streaming) {
      return
    }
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
  }, [environmentId, refreshNonce, logsRefreshNonce, streaming])

  useEffect(() => {
    if (!streaming) {
      setStreamConnected(false)
      return
    }
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    setState({ value: [], loading: true, error: null })

    void subscribeRuntimeRpc(
      buildTarget(environmentId),
      'magpie.logsStream',
      { lines: 50 },
      {
        onEvent: (raw) => {
          if (cancelled) {
            return
          }
          const event = parseLogStreamEvent(raw)
          if (!event) {
            return
          }
          if (event.type === 'ready') {
            setStreamConnected(true)
            setState((prev) => ({ ...prev, loading: false, error: null }))
          } else if (event.type === 'lines') {
            setState((prev) => ({
              value: [...(prev.value ?? []), ...event.lines].slice(-MAX_TAIL_LINES),
              loading: false,
              error: null
            }))
          } else if (event.type === 'error') {
            setState((prev) => ({ ...prev, loading: false, error: event.message }))
          } else if (event.type === 'end') {
            setStreamConnected(false)
          }
        },
        onError: (cause) => {
          if (!cancelled) {
            setStreamConnected(false)
            setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(cause) }))
          }
        },
        onClose: () => {
          if (!cancelled) {
            setStreamConnected(false)
          }
        }
      }
    )
      .then((sub) => {
        if (cancelled) {
          sub.unsubscribe()
        } else {
          unsubscribe = sub.unsubscribe
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setStreamConnected(false)
          setState((prev) => ({ ...prev, loading: false, error: toErrorMessage(cause) }))
        }
      })

    return () => {
      cancelled = true
      setStreamConnected(false)
      unsubscribe?.()
    }
  }, [environmentId, streaming, logsRefreshNonce])

  return {
    logs: state.value,
    logsLoading: state.loading,
    logsError: state.error,
    streamConnected,
    refreshLogs: () => setLogsRefreshNonce((value) => value + 1)
  }
}
