import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieAddProviderInput,
  MagpiePresetsResponse,
  MagpieProviderPreset,
  MagpieProviderSummary,
  MagpieProviderTestResponse,
  MagpieProvidersResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

async function runProviderMutation(args: {
  target: RuntimeClientTarget
  method: string
  params: unknown
  busyKey: string
  successMessage: string
  onProviders: (providers: MagpieProviderSummary[]) => void
  onBusyChange: (key: string | null) => void
  onMutated?: () => void
}): Promise<boolean> {
  args.onBusyChange(args.busyKey)
  try {
    const response = await callRuntimeRpc<MagpieProvidersResponse>(
      args.target,
      args.method,
      args.params
    )
    args.onProviders(response.providers)
    toast.success(args.successMessage)
    args.onMutated?.()
    return true
  } catch (cause) {
    toast.error(toErrorMessage(cause))
    return false
  } finally {
    args.onBusyChange(null)
  }
}

async function runProviderTestAction(args: {
  target: RuntimeClientTarget
  id: string
  onResult: (result: MagpieProviderTestResponse) => void
  onBusyChange: (key: string | null) => void
}): Promise<void> {
  args.onBusyChange(`test:${args.id}`)
  try {
    const result = await callRuntimeRpc<MagpieProviderTestResponse>(
      args.target,
      'magpie.testProvider',
      { id: args.id }
    )
    args.onResult(result)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    args.onBusyChange(null)
  }
}

async function fetchPresetsList(
  target: RuntimeClientTarget,
  onPresets: (presets: MagpieProviderPreset[]) => void,
  onLoading: (loading: boolean) => void
): Promise<void> {
  onLoading(true)
  try {
    const res = await callRuntimeRpc<MagpiePresetsResponse>(target, 'magpie.presets', {})
    onPresets(res.presets)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onLoading(false)
  }
}

export function useMagpieProvidersData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  onMutated?: () => void
) {
  const t = useTranslate()
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const [providers, setProviders] = useState<MagpieProviderSummary[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presets, setPresets] = useState<MagpieProviderPreset[] | null>(null)
  const [presetsLoading, setPresetsLoading] = useState(false)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [testResultsById, setTestResultsById] = useState<
    Record<string, MagpieProviderTestResponse>
  >({})

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    void callRuntimeRpc<MagpieProvidersResponse>(
      buildTarget(environmentId),
      'magpie.providers',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setProviders(res.providers)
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
  }, [environmentId, refreshNonce])

  const loadPresets = useCallback(() => {
    return fetchPresetsList(buildTarget(environmentId), setPresets, setPresetsLoading)
  }, [environmentId])

  const addProvider = useCallback(
    (input: MagpieAddProviderInput) =>
      runProviderMutation({
        target: buildTarget(environmentId),
        method: 'magpie.addProvider',
        params: input,
        busyKey: 'add',
        successMessage: t('settings.magpie.providers.added', 'Provider added.'),
        onProviders: setProviders,
        onBusyChange: setBusyKey,
        onMutated
      }),
    [environmentId, onMutated, t]
  )

  const toggleProviderEnabled = useCallback(
    (id: string, enabled: boolean) =>
      runProviderMutation({
        target: buildTarget(environmentId),
        method: 'magpie.setProviderEnabled',
        params: { id, enabled },
        busyKey: `toggle:${id}`,
        successMessage: enabled
          ? t('settings.magpie.providers.enabledToast', 'Provider enabled.')
          : t('settings.magpie.providers.disabledToast', 'Provider disabled.'),
        onProviders: setProviders,
        onBusyChange: setBusyKey,
        onMutated
      }),
    [environmentId, onMutated, t]
  )

  const updateProviderKey = useCallback(
    (id: string, apiKey: string) =>
      runProviderMutation({
        target: buildTarget(environmentId),
        method: 'magpie.setProviderKey',
        params: { id, apiKey },
        busyKey: `key:${id}`,
        successMessage: t('settings.magpie.providers.keySaved', 'Provider API key updated.'),
        onProviders: setProviders,
        onBusyChange: setBusyKey
      }),
    [environmentId, t]
  )

  const testProvider = useCallback(
    (id: string) =>
      runProviderTestAction({
        target: buildTarget(environmentId),
        id,
        onResult: (result) =>
          setTestResultsById((prev) => ({
            ...prev,
            [result.id]: result
          })),
        onBusyChange: setBusyKey
      }),
    [environmentId]
  )

  const deleteProvider = useCallback(
    (id: string) =>
      runProviderMutation({
        target: buildTarget(environmentId),
        method: 'magpie.deleteProvider',
        params: { id },
        busyKey: `delete:${id}`,
        successMessage: t('settings.magpie.providers.deleted', 'Provider removed.'),
        onProviders: setProviders,
        onBusyChange: setBusyKey,
        onMutated
      }),
    [environmentId, onMutated, t]
  )

  return {
    providers,
    providersLoading: loading,
    providersError: error,
    presets,
    presetsLoading,
    providerActionBusy: busyKey,
    testResultsById,
    loadPresets,
    addProvider,
    toggleProviderEnabled,
    updateProviderKey,
    testProvider,
    deleteProvider
  }
}
