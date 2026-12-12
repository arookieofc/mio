import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { publishMagpieAvailability } from '@/runtime/magpie/magpie-availability'
import type {
  MagpieGatewayControlPlaneInfo,
  MagpieModelsResponse,
  MagpieQuotaEntry,
  MagpieQuotasResponse,
  MagpieStatusSnapshot,
  MagpieUsagePeriod,
  MagpieUsageSummary,
  MagpieWebControlPlaneInfo
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useMagpieAgentsData } from './use-magpie-agents-data'
import { useMagpieGroupsData } from './use-magpie-groups-data'
import { useMagpieLiveRefresh } from './use-magpie-live-refresh'
import { useMagpieProfilesData } from './use-magpie-profiles-data'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

async function runToggleWebControlPlane(
  target: RuntimeClientTarget,
  running: boolean,
  onSuccess: (nextWeb: MagpieWebControlPlaneInfo) => void,
  onBusyChange: (busy: boolean) => void
): Promise<void> {
  onBusyChange(true)
  try {
    const method = running ? 'magpie.stopWeb' : 'magpie.startWeb'
    const nextWeb = await callRuntimeRpc<MagpieWebControlPlaneInfo>(target, method, {})
    onSuccess(nextWeb)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(false)
  }
}

async function runGatewayControlPlane(
  target: RuntimeClientTarget,
  runningManaged: boolean,
  onDone: () => void,
  onBusyChange: (busy: boolean) => void
): Promise<void> {
  onBusyChange(true)
  try {
    const method = runningManaged ? 'magpie.stopGateway' : 'magpie.startGateway'
    await callRuntimeRpc<MagpieGatewayControlPlaneInfo>(target, method, {})
    onDone()
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(false)
  }
}

export function useMagpieSettingsData(target: RuntimeClientTarget) {
  const [status, setStatus] = useState<MagpieStatusSnapshot | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [statusLoading, setStatusLoading] = useState(true)

  const [period, setPeriod] = useState<MagpieUsagePeriod>('today')
  const [usage, setUsage] = useState<MagpieUsageSummary | null>(null)
  const [usageLoading, setUsageLoading] = useState(false)
  const [usageError, setUsageError] = useState<string | null>(null)

  const [quotas, setQuotas] = useState<MagpieQuotaEntry[] | null>(null)
  const [quotasLoading, setQuotasLoading] = useState(false)
  const [quotasError, setQuotasError] = useState<string | null>(null)

  const [modelsResp, setModelsResp] = useState<MagpieModelsResponse | null>(null)
  const [modelsLoading, setModelsLoading] = useState(false)
  const [modelsError, setModelsError] = useState<string | null>(null)

  const [webBusy, setWebBusy] = useState(false)
  const [gatewayBusy, setGatewayBusy] = useState(false)
  const [refreshNonce, setRefreshNonce] = useState(0)

  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const gatewayReachable = Boolean(status?.gateway.reachable)

  useEffect(() => {
    const controller = new AbortController()
    setStatusLoading(true)
    setStatusError(null)
    void callRuntimeRpc<MagpieStatusSnapshot>(
      buildTarget(environmentId),
      'magpie.status',
      {},
      { signal: controller.signal }
    )
      .then((snapshot) => {
        if (!controller.signal.aborted) {
          setStatus(snapshot)
          publishMagpieAvailability(buildTarget(environmentId), Boolean(snapshot.binary.found))
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setStatus(null)
          setStatusError(toErrorMessage(cause))
          publishMagpieAvailability(buildTarget(environmentId), false)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStatusLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce])

  useEffect(() => {
    if (!gatewayReachable) {
      setQuotas(null)
      setModelsResp(null)
      return
    }
    const controller = new AbortController()
    const requestTarget = buildTarget(environmentId)

    setQuotasLoading(true)
    setQuotasError(null)
    void callRuntimeRpc<MagpieQuotasResponse>(
      requestTarget,
      'magpie.quotas',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setQuotas(res.quotas)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setQuotasError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setQuotasLoading(false)
        }
      })

    setModelsLoading(true)
    setModelsError(null)
    void callRuntimeRpc<MagpieModelsResponse>(
      requestTarget,
      'magpie.models',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setModelsResp(res)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setModelsError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setModelsLoading(false)
        }
      })

    return () => controller.abort()
  }, [environmentId, gatewayReachable, refreshNonce])

  useEffect(() => {
    if (!gatewayReachable) {
      setUsage(null)
      return
    }
    const controller = new AbortController()
    setUsageLoading(true)
    setUsageError(null)
    void callRuntimeRpc<MagpieUsageSummary>(
      buildTarget(environmentId),
      'magpie.usage',
      { period },
      { signal: controller.signal }
    )
      .then((summary) => {
        if (!controller.signal.aborted) {
          setUsage(summary)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setUsageError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setUsageLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, gatewayReachable, period, refreshNonce])

  const live = useMagpieLiveRefresh({
    environmentId,
    gatewayReachable,
    period,
    onStatus: setStatus,
    onQuotas: setQuotas,
    onUsage: setUsage
  })

  const refresh = useCallback(() => {
    setRefreshNonce((value) => value + 1)
  }, [])

  const webRunning = Boolean(status?.web.running)

  const toggleWebControlPlane = useCallback(() => {
    return runToggleWebControlPlane(
      buildTarget(environmentId),
      webRunning,
      (nextWeb) => {
        setStatus((prev) => (prev ? { ...prev, web: nextWeb } : prev))
      },
      setWebBusy
    )
  }, [environmentId, webRunning])

  const gatewayManaged = Boolean(status?.gateway.managedByMio)

  const toggleGatewayControlPlane = useCallback(() => {
    return runGatewayControlPlane(
      buildTarget(environmentId),
      gatewayManaged,
      () => {
        setRefreshNonce((value) => value + 1)
      },
      setGatewayBusy
    )
  }, [environmentId, gatewayManaged])

  const agentsData = useMagpieAgentsData(target, refreshNonce)
  const profilesData = useMagpieProfilesData(target, refreshNonce, agentsData.setAgents)
  const groupsData = useMagpieGroupsData(target, refreshNonce, gatewayReachable, refresh)

  return {
    status,
    statusError,
    statusLoading,
    gatewayReachable,
    ...agentsData,
    ...profilesData,
    ...groupsData,
    period,
    setPeriod,
    usage,
    usageLoading,
    usageError,
    quotas,
    quotasLoading,
    quotasError,
    models: modelsResp?.models ?? null,
    modelsLoading,
    modelsError,
    webBusy,
    gatewayBusy,
    ...live,
    refresh,
    refreshNonce,
    toggleWebControlPlane,
    toggleGatewayControlPlane
  }
}
