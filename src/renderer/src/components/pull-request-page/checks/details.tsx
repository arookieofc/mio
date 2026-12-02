import React from 'react'
import {
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleX,
  ExternalLink,
  LoaderCircle,
  RefreshCw
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import CommentMarkdown from '@/components/comment-markdown/CommentMarkdown'
import { cn } from '@/lib/class-names'
import { getCheckConclusion } from '@/components/github/pr-check-counts'
import {
  formatCheckTimestamp,
  getCheckDetailsKey,
  getCheckStatusLabel
} from '@/components/github/pr-check-presentation'
import type { CheckDetailsLoadState } from '@/components/github/github-checks-tab-state'
import { CheckJobLogTail } from '@/components/right-sidebar/checks-panel/logs/check-job-log-tail'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import type {
  PRCheckAnnotation,
  PRCheckDetail,
  PRCheckJob,
  PRCheckStep
} from '../../../../../shared/github/checks/check-types'
import { resolveStepOutcome } from '../../../../../shared/source-control/checks/pr-check-step-status'
import { assignUniqueListKeys } from './details-list-keys'

export function CheckDetailsPanel({
  check,
  state,
  onRetry
}: {
  check: PRCheckDetail
  state: CheckDetailsLoadState | undefined
  onRetry: (check: PRCheckDetail, key: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const details = state?.details
  const openUrl = details?.detailsUrl ?? details?.url ?? check.url
  const startedAt = formatCheckTimestamp(details?.startedAt, intlLocale)
  const completedAt = formatCheckTimestamp(details?.completedAt, intlLocale)
  const detailsStatusCheck: PRCheckDetail = {
    ...check,
    status: (details?.status as PRCheckDetail['status'] | undefined) ?? check.status,
    conclusion: (details?.conclusion as PRCheckDetail['conclusion'] | undefined) ?? check.conclusion
  }
  const hasOutput = Boolean(details?.title || details?.summary || details?.text)
  const annotationRows = assignUniqueListKeys(details?.annotations ?? [], (annotation) =>
    [
      annotation.path ?? 'annotation',
      annotation.startLine ?? '',
      annotation.endLine ?? '',
      annotation.annotationLevel ?? '',
      annotation.title ?? '',
      annotation.message
    ].join('\0')
  )
  const jobRows = assignUniqueListKeys(details?.jobs ?? [], (job) =>
    job.id === null || job.id === undefined ? `name:${job.name}` : `id:${job.id}`
  )
  const hasAnnotations = annotationRows.length > 0
  const hasJobs = jobRows.length > 0

  return (
    <div className="mx-2 mb-2 mt-1 flex min-w-0 flex-col gap-2 rounded-md border border-border/50 bg-muted/20 px-3 py-2">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
          <span className="font-medium text-foreground">
            {t('auto.components.PullRequestPage.662bc2998d', 'Status:')}{' '}
            {getCheckStatusLabel(detailsStatusCheck, t)}
          </span>
          <CheckTimestamps startedAt={startedAt} completedAt={completedAt} />
          {check.checkRunId && (
            <span className="font-mono">
              {t('auto.components.PullRequestPage.f01bf79a79', 'check #')}
              {check.checkRunId}
            </span>
          )}
        </div>
        {openUrl && (
          <Button
            type="button"
            variant="ghost-inset"
            size="xs"
            onClick={(event) => openAppHttpLink(openUrl, { event })}
          >
            {t('auto.components.PullRequestPage.1b14d0a69c', 'Open in GitHub')}
            <ExternalLink aria-hidden="true" className="size-3" />
          </Button>
        )}
      </div>
      {state?.loading && !state.error ? (
        <div role="status" className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
          <LoaderCircle
            aria-hidden="true"
            className="size-3.5 animate-spin motion-reduce:animate-none"
          />
          {t('auto.components.PullRequestPage.d8e82b7f15', 'Loading check details…')}
        </div>
      ) : (
        <>
          {state?.error && (
            <div role="alert" className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0 wrap-anywhere text-xs text-destructive">{state.error}</div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="shrink-0"
                disabled={state.loading}
                aria-busy={state.loading}
                onClick={() => onRetry(check, getCheckDetailsKey(check))}
              >
                <RefreshCw
                  aria-hidden="true"
                  className={cn(
                    'size-3',
                    state.loading && 'animate-spin motion-reduce:animate-none'
                  )}
                />
                {state.loading
                  ? t('githubChecks.retrying', 'Retrying…')
                  : t('auto.components.PullRequestPage.5df7c41d2a', 'Retry')}
              </Button>
            </div>
          )}

          {hasJobs && (
            <div className="min-w-0 rounded-md border border-border/40 bg-background/70">
              <div className="border-b border-border/40 px-2.5 py-1.5 text-2xs font-medium">
                {t('auto.components.PullRequestPage.7720c9c3f5', 'Jobs')}
              </div>
              <ul className="divide-y divide-border/30">
                {jobRows.map(({ item: job, key }) => (
                  <li key={key}>
                    <CheckJobRow job={job} onlyJob={jobRows.length === 1} />
                  </li>
                ))}
              </ul>
            </div>
          )}

          {hasOutput && (
            <div className="min-w-0 rounded-md border border-border/40 bg-background/70 px-2.5 py-2">
              {details?.title && (
                <div className="mb-1 wrap-anywhere text-xs font-medium">{details.title}</div>
              )}
              {details?.summary && (
                <CommentMarkdown
                  content={details.summary}
                  variant="document"
                  className="min-w-0 max-w-full overflow-hidden break-words text-xs leading-relaxed [&_a]:break-all [&_code]:break-words [&_pre]:max-w-full"
                />
              )}
              {details?.text && (
                <CommentMarkdown
                  content={details.text}
                  variant="document"
                  className="mt-2 min-w-0 max-w-full overflow-hidden break-words text-xs leading-relaxed [&_a]:break-all [&_code]:break-words [&_pre]:max-w-full"
                />
              )}
            </div>
          )}

          {hasAnnotations && (
            <div className="min-w-0 rounded-md border border-border/40 bg-background/70">
              <div className="border-b border-border/40 px-2.5 py-1.5 text-2xs font-medium">
                {t('auto.components.PullRequestPage.8432d17901', 'Annotations')}
              </div>
              <ul className="divide-y divide-border/30">
                {annotationRows.map(({ item: annotation, key }) => (
                  <CheckAnnotationRow key={key} annotation={annotation} />
                ))}
              </ul>
            </div>
          )}

          {!state?.error && !hasOutput && !hasAnnotations && !hasJobs && (
            <div className="text-xs text-muted-foreground">
              {getCheckConclusion(check) === 'action_required'
                ? t(
                    'auto.components.PullRequestPage.checkActionRequiredHint',
                    'Needs a manual action on GitHub (e.g. approving the run) to unblock merging.'
                  )
                : t(
                    'auto.components.PullRequestPage.1550675e5f',
                    'No inline output is available for this check.'
                  )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

function CheckTimestamps({
  startedAt,
  completedAt
}: {
  startedAt: string | null
  completedAt: string | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <>
      {startedAt && (
        <span>
          {t('auto.components.PullRequestPage.76551b1161', 'Started')} {startedAt}
        </span>
      )}
      {completedAt && (
        <span>
          {t('auto.components.PullRequestPage.000f90afcf', 'Completed')} {completedAt}
        </span>
      )}
    </>
  )
}

function DisclosureChevron(): React.JSX.Element {
  return (
    <ChevronRight
      aria-hidden="true"
      className="size-3 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
    />
  )
}

const outcomePresentation = {
  success: { Icon: CircleCheck, color: 'text-status-success' },
  failure: { Icon: CircleX, color: 'text-destructive' },
  skipped: { Icon: CircleMinus, color: 'text-muted-foreground' },
  pending: { Icon: CircleDashed, color: 'text-muted-foreground' }
}

function CheckExecutionRow({
  entry,
  className,
  defaultOpen,
  children
}: {
  entry: PRCheckJob | PRCheckStep
  className?: string
  defaultOpen?: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  const t = useTranslate()
  const outcome = resolveStepOutcome(entry)
  const { Icon, color } = outcomePresentation[outcome]
  const status = entry.conclusion ?? entry.status
  const rowClassName = cn('flex min-w-0 items-center gap-2 px-2 text-xs font-normal', className)
  const label = (
    <>
      <Icon aria-hidden="true" className={cn('size-3.5 shrink-0', color)} />
      <span className="min-w-0 flex-1 wrap-anywhere">{entry.name}</span>
      <span
        className={cn(
          'max-w-1/3 wrap-anywhere text-right text-2xs capitalize',
          outcome === 'failure' ? 'text-destructive' : 'text-muted-foreground'
        )}
      >
        {status?.replaceAll('_', ' ') ?? t('auto.components.PullRequestPage.77d9388fb0', 'unknown')}
      </span>
    </>
  )

  return children ? (
    <Collapsible defaultOpen={defaultOpen}>
      <CollapsibleTrigger variant="full-bleed-row">
        <span className={cn(rowClassName, 'flex-1')}>
          <DisclosureChevron />
          {label}
        </span>
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  ) : (
    <div className={cn(rowClassName, 'py-2 pl-7')}>{label}</div>
  )
}

function CheckJobRow({ job, onlyJob }: { job: PRCheckJob; onlyJob: boolean }): React.JSX.Element {
  const steps = assignUniqueListKeys(job.steps, (step) => step.name)
  const failed =
    resolveStepOutcome(job) === 'failure' ||
    job.steps.some((step) => resolveStepOutcome(step) === 'failure')
  const hasLogExcerpt = Boolean(job.logTail)

  return (
    <CheckExecutionRow entry={job} className="font-medium" defaultOpen={onlyJob || failed}>
      {(steps.length > 0 || hasLogExcerpt) && (
        <div className="border-t border-border/30 bg-muted/20">
          {steps.length > 0 && (
            <ol className="divide-y divide-border/30 pl-5">
              {steps.map(({ item: step, key }) => (
                <li key={key}>
                  <CheckStepRow step={step} />
                </li>
              ))}
            </ol>
          )}
          {hasLogExcerpt && (
            <div className="px-3 pb-2">
              <CheckJobLogTail job={job} surface="details" />
            </div>
          )}
        </div>
      )}
    </CheckExecutionRow>
  )
}

function CheckStepRow({ step }: { step: PRCheckStep }): React.JSX.Element {
  const intlLocale = useIntlLocale()
  const startedAt = formatCheckTimestamp(step.startedAt, intlLocale)
  const completedAt = formatCheckTimestamp(step.completedAt, intlLocale)

  return (
    <CheckExecutionRow entry={step}>
      {(startedAt || completedAt) && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 pr-2 pb-2 pl-12 text-2xs text-muted-foreground">
          <CheckTimestamps startedAt={startedAt} completedAt={completedAt} />
        </div>
      )}
    </CheckExecutionRow>
  )
}

function CheckAnnotationRow({ annotation }: { annotation: PRCheckAnnotation }): React.JSX.Element {
  const t = useTranslate()
  const locationId = React.useId()
  const { path, startLine, endLine, annotationLevel, title, message, rawDetails } = annotation
  const lineRange =
    startLine == null
      ? ''
      : `:${startLine}${endLine != null && endLine > startLine ? `–${endLine}` : ''}`

  return (
    <li className="min-w-0 px-2.5 py-2 text-xs">
      <div className="flex min-w-0 items-baseline gap-2 text-2xs">
        <span
          id={locationId}
          className="min-w-0 flex-1 font-mono wrap-anywhere text-muted-foreground"
        >
          {path ?? t('auto.components.PullRequestPage.35a0573f41', 'Annotation')}
          {lineRange}
        </span>
        {annotationLevel && (
          <span
            className={cn(
              'max-w-1/3 wrap-anywhere text-right capitalize',
              annotationLevel === 'failure' && 'text-destructive',
              annotationLevel === 'warning' && 'text-status-warning-text'
            )}
          >
            {annotationLevel}
          </span>
        )}
      </div>
      {title && <div className="mt-1 wrap-anywhere font-medium">{title}</div>}
      {message && <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{message}</p>}
      {rawDetails && (
        <Collapsible className="mt-1">
          <CollapsibleTrigger variant="full-bleed-row" aria-describedby={locationId}>
            <span className="flex min-w-0 items-center gap-2 text-2xs">
              <DisclosureChevron />
              {t('auto.components.PullRequestPage.annotationDetails', 'Annotation details')}
            </span>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <pre className="rounded-md bg-muted/40 p-2 font-mono text-2xs whitespace-pre-wrap wrap-anywhere">
              {rawDetails}
            </pre>
          </CollapsibleContent>
        </Collapsible>
      )}
    </li>
  )
}
