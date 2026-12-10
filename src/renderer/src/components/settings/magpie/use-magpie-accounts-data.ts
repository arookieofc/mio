import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieAccountsResponse,
  MagpieSubscriptionAccount
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

async function runAccountAction(
  target: RuntimeClientTarget,
  action: { kind: 'switch'; agent: string; target: string } | { kind: 'refresh' },
  busyKey: string,
  onAccounts: (accounts: MagpieSubscriptionAccount[]) => void,
  onBusyChange: (key: string | null) => void,
  messages: { switched: string; refreshed: string }
): Promise<void> {
  onBusyChange(busyKey)
  try {
    const response =
      action.kind === 'switch'
        ? await callRuntimeRpc<MagpieAccountsResponse>(target, 'magpie.switchAccount', {
            agent: action.agent,
            target: action.target
          })
        : await callRuntimeRpc<MagpieAccountsResponse>(target, 'magpie.refreshAccounts', {})
    onAccounts(response.accounts)
    toast.success(action.kind === 'switch' ? messages.switched : messages.refreshed)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(null)
  }
}

export function useMagpieAccountsData(target: RuntimeClientTarget, refreshNonce: number) {
  const t = useTranslate()
  const [accounts, setAccounts] = useState<MagpieSubscriptionAccount[] | null>(null)
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState<string | null>(null)
  const [accountActionBusy, setAccountActionBusy] = useState<string | null>(null)

  const environmentId = target.kind === 'environment' ? target.environmentId : null

  useEffect(() => {
    const controller = new AbortController()
    setAccountsLoading(true)
    setAccountsError(null)
    void callRuntimeRpc<MagpieAccountsResponse>(
      buildTarget(environmentId),
      'magpie.accounts',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setAccounts(res.accounts)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setAccountsError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAccountsLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce])

  const switchAccount = useCallback(
    (agent: string, switchTarget: string) =>
      runAccountAction(
        buildTarget(environmentId),
        { kind: 'switch', agent, target: switchTarget },
        `switch:${agent}:${switchTarget}`,
        setAccounts,
        setAccountActionBusy,
        {
          switched: t('settings.magpie.accounts.switched', 'Account switched.'),
          refreshed: t('settings.magpie.accounts.refreshed', 'Sign-ins refreshed.')
        }
      ),
    [environmentId, t]
  )

  const refreshAccounts = useCallback(
    () =>
      runAccountAction(
        buildTarget(environmentId),
        { kind: 'refresh' },
        'refresh',
        setAccounts,
        setAccountActionBusy,
        {
          switched: t('settings.magpie.accounts.switched', 'Account switched.'),
          refreshed: t('settings.magpie.accounts.refreshed', 'Sign-ins refreshed.')
        }
      ),
    [environmentId, t]
  )

  return {
    accounts,
    accountsLoading,
    accountsError,
    accountActionBusy,
    switchAccount,
    refreshAccounts
  }
}
