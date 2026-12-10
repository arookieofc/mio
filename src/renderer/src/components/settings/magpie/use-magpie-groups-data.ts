import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieGroupsResponse,
  MagpieRoutingGroup,
  MagpieSyncResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

async function runCatalogSync(
  target: RuntimeClientTarget,
  onSynced: () => void,
  onBusyChange: (busy: boolean) => void,
  successMessage: string
): Promise<void> {
  onBusyChange(true)
  try {
    await callRuntimeRpc<MagpieSyncResponse>(target, 'magpie.sync', {})
    toast.success(successMessage)
    onSynced()
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(false)
  }
}

export function useMagpieGroupsData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  gatewayReachable: boolean,
  onSynced: () => void
) {
  const t = useTranslate()
  const [groups, setGroups] = useState<MagpieRoutingGroup[] | null>(null)
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [groupsError, setGroupsError] = useState<string | null>(null)
  const [syncBusy, setSyncBusy] = useState(false)

  const environmentId = target.kind === 'environment' ? target.environmentId : null

  useEffect(() => {
    if (!gatewayReachable) {
      setGroups(null)
      return
    }
    const controller = new AbortController()
    setGroupsLoading(true)
    setGroupsError(null)
    void callRuntimeRpc<MagpieGroupsResponse>(
      buildTarget(environmentId),
      'magpie.groups',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setGroups(res.groups)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setGroupsError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setGroupsLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, gatewayReachable, refreshNonce])

  const syncCatalog = useCallback(() => {
    return runCatalogSync(
      buildTarget(environmentId),
      onSynced,
      setSyncBusy,
      t('settings.magpie.models.syncSuccess', 'Model catalog synced.')
    )
  }, [environmentId, onSynced, t])

  return {
    groups,
    groupsLoading,
    groupsError,
    syncBusy,
    syncCatalog
  }
}
