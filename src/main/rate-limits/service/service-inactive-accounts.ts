import { fetchInactiveClaudeAccountUsage } from '../providers/claude/claude-managed-account-usage'
import { fetchCodexRateLimits } from '../providers/codex/codex-fetcher'
import { RateLimitServicePolling } from './service-polling'
import { INACTIVE_CODEX_PROBE_STAGGER_MS, INACTIVE_FETCH_DEBOUNCE_MS } from './service-types'
import { delayUnlessAborted } from '../../../shared/concurrency/abort-aware-delay'
import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'

type InactiveUsageScope = {
  cache: Map<string, ProviderRateLimits>
  fetching: Set<string>
  signal: AbortSignal
  isCurrentGeneration: () => boolean
  isInactive: (accountId: string) => boolean
}

function isStaleInactiveFetch(scope: InactiveUsageScope, accountId: string): boolean {
  return scope.signal.aborted || !scope.isCurrentGeneration() || !scope.isInactive(accountId)
}

function pruneInactiveUsage(
  accounts: readonly { id: string }[],
  cache: Map<string, ProviderRateLimits>,
  fetching: Set<string>
): void {
  const ids = new Set(accounts.map((account) => account.id))
  for (const usage of [cache, fetching]) {
    for (const accountId of usage.keys()) {
      if (!ids.has(accountId)) {
        usage.delete(accountId)
      }
    }
  }
}

export abstract class RateLimitServiceInactiveAccounts extends RateLimitServicePolling {
  async fetchInactiveClaudeAccountsOnOpen(): Promise<void> {
    if (!this.isClaudeOAuthUsageEnabled()) {
      return
    }
    if (Date.now() - this.lastInactiveClaudeFetchAt < INACTIVE_FETCH_DEBOUNCE_MS) {
      return
    }
    this.pruneInactiveClaudeState()
    if (this.inactiveClaudeFetching.size > 0) {
      return
    }
    const accounts = (this.inactiveClaudeAccountsResolver?.() ?? []).filter(
      (account) => !this.isRetryAfterActive(this.inactiveClaudeCache.get(account.id) ?? null)
    )
    if (accounts.length === 0) {
      return
    }
    const fetchGeneration = this.inactiveClaudeAccountsGeneration
    const controller = this.beginFetchCycle()
    const signal = this.claudeUsageFetchSignal(controller.signal)
    const scope: InactiveUsageScope = {
      cache: this.inactiveClaudeCache,
      fetching: this.inactiveClaudeFetching,
      signal,
      isCurrentGeneration: () => fetchGeneration === this.inactiveClaudeAccountsGeneration,
      isInactive: (id) =>
        (this.inactiveClaudeAccountsResolver?.() ?? []).some((account) => account.id === id)
    }

    for (const account of accounts) {
      this.inactiveClaudeFetching.add(account.id)
    }
    this.pushToRenderer()

    try {
      for (const account of accounts) {
        if (this.skipStaleInactiveAccount(scope, account.id)) {
          continue
        }
        await this.fetchInactiveUsageAccount(scope, account.id, () =>
          fetchInactiveClaudeAccountUsage(account, {
            allowUsagePanelSupplement: this.shouldAllowClaudeUsagePanelSupplement(),
            networkProxySettings: this.networkProxySettingsResolver?.(),
            signal
          })
        )
      }

      if (!signal.aborted && scope.isCurrentGeneration()) {
        this.lastInactiveClaudeFetchAt = Date.now()
      }
    } finally {
      this.finishFetchCycle(controller)
    }
  }

  async fetchInactiveCodexAccountsOnOpen(): Promise<void> {
    if (Date.now() - this.lastInactiveCodexFetchAt < INACTIVE_FETCH_DEBOUNCE_MS) {
      return
    }
    this.pruneInactiveCodexState()
    if (this.inactiveCodexFetchInFlight) {
      return
    }
    const accounts = this.inactiveCodexAccountsResolver?.() ?? []
    if (accounts.length === 0) {
      return
    }
    // Switching can activate a previewed account mid-fetch; ignore its stale preview result.
    const fetchGeneration = this.inactiveCodexAccountsGeneration
    const controller = this.beginFetchCycle()
    const signal = controller.signal
    const scope: InactiveUsageScope = {
      cache: this.inactiveCodexCache,
      fetching: this.inactiveCodexFetching,
      signal,
      isCurrentGeneration: () => fetchGeneration === this.inactiveCodexAccountsGeneration,
      isInactive: (id) =>
        (this.inactiveCodexAccountsResolver?.() ?? []).some((account) => account.id === id)
    }
    this.inactiveCodexFetchInFlight = true

    let staggerNextProbe = false
    try {
      for (const account of accounts) {
        if (this.skipStaleInactiveAccount(scope, account.id)) {
          continue
        }
        if (staggerNextProbe) {
          await delayUnlessAborted(INACTIVE_CODEX_PROBE_STAGGER_MS, signal)
          if (this.skipStaleInactiveAccount(scope, account.id)) {
            continue
          }
        }
        const home = await account.resolveHome()
        if (home.kind === 'skip') {
          continue
        }
        staggerNextProbe = true
        this.inactiveCodexFetching.add(account.id)
        this.pushToRenderer()
        // Read the managed home directly; do not materialize credentials in the shared runtime.
        await this.fetchInactiveUsageAccount(scope, account.id, () =>
          fetchCodexRateLimits({
            codexHomePath: home.managedHomePath,
            readingAccount: account.readingAccount,
            networkProxySettings: this.networkProxySettingsResolver?.(),
            signal
          })
        )
      }

      if (!signal.aborted && scope.isCurrentGeneration()) {
        this.lastInactiveCodexFetchAt = Date.now()
      }
    } finally {
      this.inactiveCodexFetchInFlight = false
      this.finishFetchCycle(controller)
    }
  }

  evictInactiveClaudeCache(accountId: string): void {
    this.inactiveClaudeAccountsGeneration += 1
    this.inactiveClaudeCache.delete(accountId)
    this.inactiveClaudeFetching.delete(accountId)
    this.pushToRenderer()
  }

  protected pruneInactiveClaudeState(): void {
    pruneInactiveUsage(
      this.inactiveClaudeAccountsResolver?.() ?? [],
      this.inactiveClaudeCache,
      this.inactiveClaudeFetching
    )
  }

  protected pruneInactiveCodexState(): void {
    pruneInactiveUsage(
      this.inactiveCodexAccountsResolver?.() ?? [],
      this.inactiveCodexCache,
      this.inactiveCodexFetching
    )
  }

  evictInactiveCodexCache(accountId: string): void {
    // Clear one account without invalidating sibling fetches/results.
    this.inactiveCodexCache.delete(accountId)
    this.inactiveCodexFetching.delete(accountId)
    this.pushToRenderer()
  }

  private skipStaleInactiveAccount(scope: InactiveUsageScope, accountId: string): boolean {
    if (!isStaleInactiveFetch(scope, accountId)) {
      return false
    }
    scope.fetching.delete(accountId)
    if (!scope.isInactive(accountId)) {
      scope.cache.delete(accountId)
    }
    this.pushToRenderer()
    return true
  }

  private async fetchInactiveUsageAccount(
    scope: InactiveUsageScope,
    accountId: string,
    fetchUsage: () => Promise<ProviderRateLimits>
  ): Promise<void> {
    try {
      const fresh = await fetchUsage()
      if (this.skipStaleInactiveAccount(scope, accountId)) {
        return
      }
      const cached = scope.cache.get(accountId) ?? null
      scope.cache.set(accountId, this.applyStalePolicy(fresh, cached))
    } catch {
      // Isolate an account's failures so sibling previews continue.
      if (isStaleInactiveFetch(scope, accountId)) {
        scope.cache.delete(accountId)
      }
    }
    scope.fetching.delete(accountId)
    this.pushToRenderer()
  }
}
