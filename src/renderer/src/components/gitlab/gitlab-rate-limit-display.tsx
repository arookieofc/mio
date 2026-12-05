import React from 'react'
import { Gauge, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  GetGitLabRateLimitResult,
  GitLabRateLimitSnapshot
} from '../../../../shared/gitlab/gitlab-types'
import { useProviderRateLimitScope } from '@/components/provider-accounts/use-provider-host-scope'
import { ProviderHostScopeControl } from '@/components/provider-accounts/ProviderHostScopeControl'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { formatUiNarrowDuration } from '@/i18n/relative-time-format'
import {
  useRateLimitSnapshot,
  type RateLimitSnapshotState
} from '@/components/provider-accounts/use-rate-limit-snapshot'

export function formatGitLabRateLimitReset(
  resetAt: number | null,
  t: Translate = translate,
  intlLocale?: string
): string {
  if (resetAt === null) {
    return t('auto.components.gitlab.gitlab.rate.limit.display.resetUnknown', 'unknown')
  }
  const deltaSec = Math.max(0, resetAt - Math.floor(Date.now() / 1000))
  if (deltaSec < 60) {
    return formatUiNarrowDuration(deltaSec, 'second', intlLocale)
  }
  return formatUiNarrowDuration(Math.round(deltaSec / 60), 'minute', intlLocale)
}

export function toneForGitLabBucket(remaining: number, limit: number): 'ok' | 'warn' | 'crit' {
  if (limit <= 0) {
    return 'ok'
  }
  const pct = remaining / limit
  if (pct < 0.1) {
    return 'crit'
  }
  if (pct < 0.25) {
    return 'warn'
  }
  return 'ok'
}

export function useGitLabRateLimitSnapshot(
  target: RuntimeClientTarget,
  options?: { autoRefresh?: boolean }
): RateLimitSnapshotState<GitLabRateLimitSnapshot> {
  return useRateLimitSnapshot(target, 'gitlab.rateLimit', readGitLabRateLimit, options)
}

function readGitLabRateLimit(params?: {
  force?: boolean
}): Promise<GetGitLabRateLimitResult | undefined> {
  return window.api.gl.rateLimit(params)
}

function GitLabRateLimitRows({
  snapshot
}: {
  snapshot: GitLabRateLimitSnapshot
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const rest = snapshot.rest
  if (!rest) {
    return (
      <div className="text-xs text-muted-foreground">
        {t(
          'auto.components.gitlab.gitlab.rate.limit.display.953f7c6062',
          'This GitLab host did not return rate-limit headers.'
        )}
      </div>
    )
  }
  const tone = toneForGitLabBucket(rest.remaining, rest.limit)
  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="flex items-center justify-between gap-3">
        <span className="text-muted-foreground">
          {t('auto.components.gitlab.gitlab.rate.limit.display.0a891e8935', 'REST API')}
        </span>
        <span
          className={cn(
            'tabular-nums text-foreground',
            tone === 'crit' && 'text-red-600 dark:text-red-300',
            tone === 'warn' && 'text-amber-700 dark:text-amber-300'
          )}
        >
          {t(
            'auto.components.gitlab.gitlab.rate.limit.display.remainingOfLimit',
            '{{remaining}} of {{limit}} left, resets in {{reset}}',
            {
              remaining: rest.remaining,
              limit: rest.limit,
              reset: formatGitLabRateLimitReset(rest.resetAt, t, intlLocale)
            }
          )}
        </span>
      </div>
    </div>
  )
}

export function GitLabRateLimitPanel({
  className,
  target
}: {
  className?: string
  /** The host chosen at the top of Settings. */
  target: RuntimeClientTarget
}): React.JSX.Element {
  const t = useTranslate()
  const { snapshot, hasError, isFetching, refresh } = useGitLabRateLimitSnapshot(target)
  const budgetScope = useProviderRateLimitScope(target, 'GitLab')

  return (
    <div className={cn('space-y-3 rounded-md border border-border/60 p-3', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Gauge className="size-4" />
            {t('auto.components.gitlab.gitlab.rate.limit.display.14e144f7a7', 'GitLab API Budget')}
          </div>
          <p className="text-xs text-muted-foreground">
            {t(
              'auto.components.gitlab.gitlab.rate.limit.display.2f9c16d6c3',
              'Mio uses REST through the GitLab CLI.'
            )}
          </p>
          <ProviderHostScopeControl
            labelPrefix={t(
              'auto.components.gitlab.gitlab.rate.limit.display.budget_scope_prefix',
              'Budget scope'
            )}
            scope={budgetScope}
            className="text-xs"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          onClick={() => void refresh(true)}
          disabled={isFetching}
          aria-label={t(
            'auto.components.gitlab.gitlab.rate.limit.display.a2f68645ac',
            'Refresh GitLab API budget'
          )}
        >
          <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />
        </Button>
      </div>
      {hasError ? (
        <div className="text-xs text-muted-foreground">
          {t(
            'auto.components.gitlab.gitlab.rate.limit.display.a2d3d1fdde',
            'GitLab API budget is unavailable.'
          )}
        </div>
      ) : snapshot ? (
        <GitLabRateLimitRows snapshot={snapshot} />
      ) : (
        <div className="text-xs text-muted-foreground">
          {t(
            'auto.components.gitlab.gitlab.rate.limit.display.ebc0e8ecf1',
            'Loading GitLab API budget...'
          )}
        </div>
      )}
    </div>
  )
}
