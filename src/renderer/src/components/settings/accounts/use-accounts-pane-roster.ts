import { useEffect, useReducer, useState } from 'react'
import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import {
  emptyClaudeAccountsState,
  emptyCodexAccountsState,
  getProviderAccountsOwnerKey,
  watchProviderAccounts
} from '@/runtime/provider-accounts/observations/runtime-provider-accounts-client'
import type { RateLimitState } from '../../../../../shared/agent-usage/rate-limits/rate-limit-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { OrderedAccountProvider } from '../../../../../shared/agent-accounts/provider-account-order'

export function useAccountsPaneRoster(environmentId: string | null) {
  const [ownerCodexAccounts, setCodexAccounts] = useState(emptyCodexAccountsState)
  const [codexAccountsLoaded, setCodexAccountsLoaded] = useState(false)
  const [ownerClaudeAccounts, setClaudeAccounts] = useState(emptyClaudeAccountsState)
  const [rosterOwner, setRosterOwner] = useState<Partial<Record<OrderedAccountProvider, string>>>(
    {}
  )
  const [ownerUsage, setOwnerUsage] = useState<{
    environmentId: string
    rateLimits: RateLimitState | null
  } | null>(null)
  const [revision, reload] = useReducer((count: number) => count + 1, 0)
  useEffect(() => {
    const owner: RuntimeClientTarget = environmentId
      ? { kind: 'environment', environmentId }
      : { kind: 'local' }
    const ownerKey = getProviderAccountsOwnerKey(owner)
    const watcher = watchProviderAccounts(owner, {
      onSnapshot: (snapshot) => {
        const codexLoaded = !snapshot.failedProviders?.includes('codex')
        const claudeLoaded = !snapshot.failedProviders?.includes('claude')
        setRosterOwner((current) => {
          const claude = claudeLoaded ? ownerKey : current.claude
          const codex = codexLoaded ? ownerKey : current.codex
          return current.claude === claude && current.codex === codex ? current : { claude, codex }
        })
        if (codexLoaded) {
          setCodexAccounts(snapshot.codex)
          setCodexAccountsLoaded(true)
        }
        if (claudeLoaded) {
          setClaudeAccounts(snapshot.claude)
        }
        if (environmentId) {
          setOwnerUsage({ environmentId, rateLimits: snapshot.rateLimits })
        }
      },
      onClosedAfterSnapshot: () => {
        setOwnerUsage(null)
        setRosterOwner({})
      },
      onError: (error) => {
        toast.error(
          translate(
            'auto.components.settings.AccountsPane.loadAccountsFailed',
            'Could not load provider accounts.'
          ),
          { description: String((error as Error)?.message ?? error) }
        )
      }
    })
    return () => watcher.close()
  }, [environmentId, revision])
  return {
    ownerCodexAccounts,
    setCodexAccounts,
    codexAccountsLoaded,
    setCodexAccountsLoaded,
    ownerClaudeAccounts,
    setClaudeAccounts,
    ownerUsage,
    rosterOwner,
    reload
  }
}
