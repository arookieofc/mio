import type {
  AntigravityAccountUsage,
  ProviderRateLimits,
  RateLimitRuntimeTarget
} from '../../../../shared/agent-usage/rate-limits/rate-limit-types'

export type AntigravityUsageLogin = {
  /** Stable across agy token refreshes; changes when a different login is stored. */
  key: string
  accountId: string | null
  email: string | null
}

export type AntigravityUsageReadStart = {
  login: AntigravityUsageLogin | null
  accounts: AntigravityAccountUsage[]
}

export type AntigravityUsageReadFinish =
  | { switched: true }
  | {
      switched: false
      account: { id: string | null; email: string | null }
      accounts: AntigravityAccountUsage[]
    }

/** Binds agy readings to the saved account that was signed in for the whole read. */
export type AntigravityAccountUsageRecorder = {
  /** Null when no account is saved, so unsaved setups never read native credentials. */
  begin(target: RateLimitRuntimeTarget): Promise<AntigravityUsageReadStart | null>
  finish(
    target: RateLimitRuntimeTarget,
    login: AntigravityUsageLogin,
    limits: ProviderRateLimits
  ): Promise<AntigravityUsageReadFinish>
}
