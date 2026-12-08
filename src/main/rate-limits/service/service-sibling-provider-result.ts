import type { ProviderRateLimits } from '../../../shared/agent-usage/rate-limits/rate-limit-types'

export type SettledProviderResult =
  | { status: 'fulfilled'; value: ProviderRateLimits }
  | { status: 'rejected'; reason: unknown }

export function settleSiblingProviderFetch(
  pending: Promise<ProviderRateLimits>
): Promise<SettledProviderResult> {
  return pending.then(
    (value) => ({ status: 'fulfilled', value }),
    (reason) => ({ status: 'rejected', reason })
  )
}

export function resolveProviderFetchResult(
  provider: ProviderRateLimits['provider'],
  settled: SettledProviderResult
): ProviderRateLimits {
  return settled.status === 'fulfilled'
    ? settled.value
    : providerFetchError(provider, settled.reason)
}

export function providerFetchError(
  provider: ProviderRateLimits['provider'],
  reason: unknown
): ProviderRateLimits {
  return {
    provider,
    session: null,
    weekly: null,
    ...(provider === 'opencode-go' ? { monthly: null } : {}),
    updatedAt: Date.now(),
    error: reason instanceof Error ? reason.message : 'Unknown error',
    status: 'error'
  }
}
