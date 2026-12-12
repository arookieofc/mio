import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieGroupRuleAddInput,
  MagpieGroupsResponse,
  MagpieRoutingGroup,
  MagpieRoutingGroupDetail,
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

async function runGroupMutation(args: {
  target: RuntimeClientTarget
  method: string
  params: unknown
  busyKey: string
  successMessage: string
  onResult: (response: MagpieGroupsResponse) => void
  onBusyChange: (key: string | null) => void
}): Promise<boolean> {
  args.onBusyChange(args.busyKey)
  try {
    const response = await callRuntimeRpc<MagpieGroupsResponse>(
      args.target,
      args.method,
      args.params
    )
    args.onResult(response)
    toast.success(args.successMessage)
    return true
  } catch (cause) {
    toast.error(toErrorMessage(cause))
    return false
  } finally {
    args.onBusyChange(null)
  }
}

async function runRuleMutation(args: {
  target: RuntimeClientTarget
  method: string
  params: unknown
  busyKey: string
  successMessage: string
  onResult: (response: MagpieGroupsResponse) => void
  onBusyChange: (key: string | null) => void
}): Promise<MagpieRoutingGroupDetail | null> {
  args.onBusyChange(args.busyKey)
  try {
    const detail = await callRuntimeRpc<MagpieRoutingGroupDetail>(
      args.target,
      args.method,
      args.params
    )
    toast.success(args.successMessage)
    void callRuntimeRpc<MagpieGroupsResponse>(
      args.target,
      'magpie.groups',
      {},
      { background: true }
    )
      .then(args.onResult)
      .catch(() => {})
    return detail
  } catch (cause) {
    toast.error(toErrorMessage(cause))
    return null
  } finally {
    args.onBusyChange(null)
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
  const [hiddenGroupIds, setHiddenGroupIds] = useState<string[]>([])
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [groupsError, setGroupsError] = useState<string | null>(null)
  const [syncBusy, setSyncBusy] = useState(false)
  const [groupActionBusy, setGroupActionBusy] = useState<string | null>(null)

  const environmentId = target.kind === 'environment' ? target.environmentId : null

  const applyGroupsResponse = useCallback((res: MagpieGroupsResponse) => {
    setGroups(res.groups)
    setHiddenGroupIds(res.hiddenGroupIds ?? [])
  }, [])

  useEffect(() => {
    if (!gatewayReachable) {
      setGroups(null)
      setHiddenGroupIds([])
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
          setHiddenGroupIds(res.hiddenGroupIds ?? [])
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

  const fetchGroupDetail = useCallback(
    (id: string) =>
      callRuntimeRpc<MagpieRoutingGroupDetail>(buildTarget(environmentId), 'magpie.groupDetail', {
        id
      }),
    [environmentId]
  )

  const addGroup = useCallback(
    (args: { name: string; models: string[]; routing?: string; stays?: string }) =>
      runGroupMutation({
        target: buildTarget(environmentId),
        method: 'magpie.addGroup',
        params: args,
        busyKey: 'add',
        successMessage: t('settings.magpie.groups.created', 'Routing group created.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const updateGroup = useCallback(
    (args: {
      id: string
      name?: string
      models?: string[]
      routing?: string
      stays?: string
      note?: string
      pick?: string
    }) =>
      runGroupMutation({
        target: buildTarget(environmentId),
        method: 'magpie.updateGroup',
        params: args,
        busyKey: `update:${args.id}`,
        successMessage: t('settings.magpie.groups.updated', 'Routing group saved.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const deleteGroup = useCallback(
    (id: string) =>
      runGroupMutation({
        target: buildTarget(environmentId),
        method: 'magpie.deleteGroup',
        params: { id },
        busyKey: `delete:${id}`,
        successMessage: t('settings.magpie.groups.deleted', 'Routing group removed.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const restoreGroup = useCallback(
    (id: string) =>
      runGroupMutation({
        target: buildTarget(environmentId),
        method: 'magpie.restoreGroup',
        params: { id },
        busyKey: `restore:${id}`,
        successMessage: t('settings.magpie.groups.restored', 'Routing group restored.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const addGroupRule = useCallback(
    (input: MagpieGroupRuleAddInput) =>
      runRuleMutation({
        target: buildTarget(environmentId),
        method: 'magpie.addGroupRule',
        params: input,
        busyKey: `rule:add:${input.groupId}`,
        successMessage: t('settings.magpie.groups.ruleAdded', 'Rule added.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const deleteGroupRule = useCallback(
    (groupId: string, index: number) =>
      runRuleMutation({
        target: buildTarget(environmentId),
        method: 'magpie.deleteGroupRule',
        params: { groupId, index },
        busyKey: `rule:delete:${groupId}:${index}`,
        successMessage: t('settings.magpie.groups.ruleDeleted', 'Rule deleted.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  const moveGroupRule = useCallback(
    (groupId: string, from: number, to: number) =>
      runRuleMutation({
        target: buildTarget(environmentId),
        method: 'magpie.moveGroupRule',
        params: { groupId, from, to },
        busyKey: `rule:move:${groupId}:${from}`,
        successMessage: t('settings.magpie.groups.ruleMoved', 'Rule order updated.'),
        onResult: applyGroupsResponse,
        onBusyChange: setGroupActionBusy
      }),
    [applyGroupsResponse, environmentId, t]
  )

  return {
    groups,
    hiddenGroupIds,
    groupsLoading,
    groupsError,
    syncBusy,
    groupActionBusy,
    syncCatalog,
    fetchGroupDetail,
    addGroup,
    updateGroup,
    deleteGroup,
    restoreGroup,
    addGroupRule,
    deleteGroupRule,
    moveGroupRule
  }
}
