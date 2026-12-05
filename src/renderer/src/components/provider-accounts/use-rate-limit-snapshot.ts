import { useCallback, useEffect, useRef, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { isWslDistroNotRunningRefusal } from '../../../../shared/remote-runtime/wsl-hosts/wsl-distro-not-running-refusal'

const REFRESH_INTERVAL_MS = 60_000

type RateLimitResult<T> = { ok: true; snapshot: T } | { ok: false; error: string }

export type RateLimitSnapshotState<T> = {
  snapshot: T | null
  hasError: boolean
  isFetching: boolean
  refresh: (force?: boolean) => Promise<void>
}

export function useRateLimitSnapshot<T>(
  target: RuntimeClientTarget,
  method: 'github.rateLimit' | 'gitlab.rateLimit',
  localRead: (params?: { force?: boolean }) => Promise<RateLimitResult<T> | undefined>,
  options?: { autoRefresh?: boolean }
): RateLimitSnapshotState<T> {
  const [snapshot, setSnapshot] = useState<T | null>(null)
  const [hasError, setHasError] = useState(false)
  const [isFetching, setIsFetching] = useState(false)
  const latestToken = useRef(0)
  const hasSnapshot = useRef(false)
  const autoRefresh = options?.autoRefresh ?? true

  const refresh = useCallback(
    async (force = false): Promise<void> => {
      const token = ++latestToken.current
      // A stopped WSL distro (where the CLI lives) is no failure: keep the last numbers if any.
      const keepsLastSnapshot = (error: unknown): boolean =>
        hasSnapshot.current && isWslDistroNotRunningRefusal(error)
      setIsFetching(true)
      try {
        const params = force ? { force: true } : undefined
        const res =
          target.kind === 'environment'
            ? await callRuntimeRpc<RateLimitResult<T>>(target, method, params ?? {}, {
                timeoutMs: 30_000
              })
            : await localRead(params)
        if (token !== latestToken.current) {
          return
        }
        if (res?.ok) {
          hasSnapshot.current = true
          setSnapshot(res.snapshot)
          setHasError(false)
        } else if (!keepsLastSnapshot(res?.error)) {
          setHasError(true)
        }
      } catch (error) {
        if (token === latestToken.current && !keepsLastSnapshot(error)) {
          setHasError(true)
        }
      } finally {
        if (token === latestToken.current) {
          setIsFetching(false)
        }
      }
    },
    [localRead, method, target]
  )

  useEffect(() => {
    if (!autoRefresh) {
      return
    }
    return installWindowVisibilityInterval({
      run: () => void refresh(false),
      intervalMs: REFRESH_INTERVAL_MS
    })
  }, [autoRefresh, refresh])

  return { snapshot, hasError, isFetching, refresh }
}
