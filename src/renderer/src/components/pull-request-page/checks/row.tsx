import React, { useId } from 'react'
import { ChevronDown, CircleDashed, Clock3, ExternalLink } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import {
  CHECK_COLOR,
  CHECK_ICON,
  checkPresentationKey
} from '@/components/right-sidebar/checks-panel/presentation/check-presentation'
import { getCheckStatusLabel } from '@/components/github/pr-check-presentation'
import type { CheckDetailsLoadState } from '@/components/github/github-checks-tab-state'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import type { PRCheckDetail } from '../../../../../shared/github/checks/check-types'
import { CheckDetailsPanel } from './details'
import { useTranslate } from '@/i18n/use-translate'

const actionsJobPath =
  /^\/[^/]+\/[^/]+\/actions\/(?:runs\/\d+\/(?:attempts\/\d+\/)?job|jobs)\/\d+\/?$/

function parseCheckHttpUrl(rawUrl: string | null | undefined): URL | null {
  if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
    return null
  }
  try {
    return new URL(rawUrl)
  } catch {
    return null
  }
}

function getCheckJobUrl(
  check: PRCheckDetail,
  details: CheckDetailsLoadState['details'] | undefined
): string | null {
  if (check.gitlabJobId !== undefined) {
    return null
  }
  const checkUrl = parseCheckHttpUrl(check.url)
  if (checkUrl && actionsJobPath.test(checkUrl.pathname)) {
    return checkUrl.href
  }
  // A details response can contain the whole workflow, including same-named jobs.
  const matches = details?.jobs.filter((job) =>
    check.checkRunId === undefined ? job.name === check.name : job.id === check.checkRunId
  )
  const jobUrl = parseCheckHttpUrl(matches?.length === 1 ? matches[0].url : null)
  if (jobUrl) {
    return jobUrl.href
  }

  for (const candidate of [details?.detailsUrl, details?.url]) {
    const url = parseCheckHttpUrl(candidate)
    if (url && actionsJobPath.test(url.pathname)) {
      return url.href
    }
  }
  return null
}

export function CheckActionsLink({
  check,
  details,
  className
}: {
  check: PRCheckDetail
  details?: CheckDetailsLoadState['details']
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const jobUrl = getCheckJobUrl(check, details)
  if (!jobUrl) {
    return null
  }

  return (
    <Button asChild variant="ghost-muted" size="toolbar" className={className}>
      <a
        href={jobUrl}
        target="_blank"
        rel="noreferrer"
        onClick={openAppHttpLinkFromAnchor}
        aria-label={t('checks.openJobInActions', 'Open {{name}} in GitHub Actions', {
          name: check.name
        })}
      >
        {t('checks.actions', 'Actions')}
        <ExternalLink aria-hidden="true" className="size-3" />
      </a>
    </Button>
  )
}

export function CheckRow({
  check,
  variant,
  expanded,
  detailsState,
  onToggle,
  onRetryDetails
}: {
  check: PRCheckDetail
  variant: 'compact' | 'page'
  expanded: boolean
  detailsState: CheckDetailsLoadState | undefined
  onToggle: (check: PRCheckDetail) => void
  onRetryDetails: (check: PRCheckDetail, key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const detailsId = useId()
  const conclusion = checkPresentationKey(check)
  const Icon = conclusion === 'pending' ? Clock3 : (CHECK_ICON[conclusion] ?? CircleDashed)
  const color = CHECK_COLOR[conclusion] ?? 'text-muted-foreground'
  const running = conclusion === 'pending' && check.status === 'in_progress'
  const statusLabel =
    check.status === 'completed' && check.conclusion === null
      ? t('auto.components.PullRequestPage.000f90afcf', 'Completed')
      : getCheckStatusLabel(check, t)

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-center gap-1">
        <Button
          type="button"
          variant="ghost-inset"
          size="menu"
          onClick={() => onToggle(check)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          className={cn(
            'h-auto min-w-0 flex-1 justify-start text-left whitespace-normal',
            variant === 'page' ? 'min-h-9.5' : 'min-h-7.5'
          )}
        >
          <span aria-hidden="true" className={cn('flex shrink-0 items-center', color)}>
            {running ? <LoadingSpinner className="size-3.5" /> : <Icon className="size-3.5" />}
          </span>
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
            <span className="min-w-0 flex-auto wrap-anywhere font-medium text-foreground">
              {check.name}
            </span>
            <span className="ml-auto wrap-anywhere text-2xs text-muted-foreground">
              {statusLabel}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-2xs text-muted-foreground">
            {t('checks.details', 'Details')}
            <ChevronDown
              aria-hidden="true"
              className={cn('size-3 motion-safe:transition-transform', !expanded && '-rotate-90')}
            />
          </span>
        </Button>
        <CheckActionsLink check={check} details={detailsState?.details} className="me-1" />
      </div>
      <div id={detailsId} hidden={!expanded}>
        {expanded && (
          <CheckDetailsPanel check={check} state={detailsState} onRetry={onRetryDetails} />
        )}
      </div>
    </div>
  )
}
