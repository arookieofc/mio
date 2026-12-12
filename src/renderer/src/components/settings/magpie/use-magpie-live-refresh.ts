import { useEffect, useState } from 'react'
import { installWindowVisibilityInterval } from '@/lib/window-activity/window-visibility-interval'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieQuotaEntry,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsagePeriod,
  MagpieUsageSummary
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const LIVE_POLL_INTERVAL_MS = 10_000

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

export function useMagpieLiveRefresh(args: {
  environmentId: string | null
  gatewayReachable: boolean
  period: MagpieUsagePeriod
  onStatus: (snapshot: MagpieStatusSnapshot) => void
  onQuotas: (quotas: MagpieQuotaEntry[]) => void
  onUsage: (summary: MagpieUsageSummary) => void
}) {
  const { environmentId, gatewayReachable, period, onStatus, onQuotas, onUsage } = args
  const [liveRefresh, setLiveRefresh] = useState(false)
  const [liveTick, setLiveTick] = useState(0)

  useEffect(() => {
    if (!liveRefresh) {
      return
    }
    return installWindowVisibilityInterval({
      run: () => setLiveTick((value) => value + 1),
      intervalMs: LIVE_POLL_INTERVAL_MS,
      slowWhileUnfocused: true
    })
  }, [liveRefresh])

  useEffect(() => {
    if (!liveRefresh || liveTick === 0) {
      return
    }
    const controller = new AbortController()
    const requestTarget = buildTarget(environmentId)

    void callRuntimeRpc<MagpieStatusSnapshot>(
      requestTarget,
      'magpie.status',
      {},
      { signal: controller.signal, background: true }
    )
      .then((snapshot) => {
        if (!controller.signal.aborted) {
          onStatus(snapshot)
        }
      })
      .catch(() => {})

    if (gatewayReachable) {
      void callRuntimeRpc<MagpieQuotasResponse>(
        requestTarget,
        'magpie.quotas',
        {},
        { signal: controller.signal, background: true }
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            onQuotas(res.quotas)
          }
        })
        .catch(() => {})

      void callRuntimeRpc<MagpieUsageSummary>(
        requestTarget,
        'magpie.usage',
        { period },
        { signal: controller.signal, background: true }
      )
        .then((summary) => {
          if (!controller.signal.aborted) {
            onUsage(summary)
          }
        })
        .catch(() => {})
    }
    return () => controller.abort()
  }, [environmentId, gatewayReachable, liveRefresh, liveTick, onQuotas, onStatus, onUsage, period])

  return {
    liveRefresh,
    setLiveRefresh,
    liveTick
  }
}
