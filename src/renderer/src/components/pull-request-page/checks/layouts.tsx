import type { ProviderCheckSummary } from '../../../../../shared/github/pull-requests/pull-request-types'
import { PRCheckEmptyDetails } from '@/components/github/pr-check-empty-details'
import { PRChecksTabLoading } from '@/components/github/pr-check-tab-loading'
import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ChevronRight, CircleDashed, Clock3 } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { LoadingSpinner, SpinnerFrame } from '@/components/ui/LoadingSpinner'
import {
  CHECK_COLOR,
  CHECK_ICON,
  checkPresentationKey
} from '@/components/right-sidebar/checks-panel/presentation/check-presentation'
import { getCheckCountChips, type getCheckCounts } from '@/components/github/pr-check-counts'
import { getCheckStatusLabel } from '@/components/github/pr-check-presentation'
import type { CheckDetailsLoadState } from '@/components/github/github-checks-tab-state'
import type { PRCheckDetail } from '../../../../../shared/github/checks/check-types'
import { useTranslate } from '@/i18n/use-translate'
import { CheckDetailsPanel } from './details'
import { assignUniqueListKeys } from './details-list-keys'
import { CheckActionsLink } from './row'

type PageCheck = { item: PRCheckDetail; key: string }
type PageCheckDetails = {
  detailsByCheckKey: Record<string, CheckDetailsLoadState>
  requestCheckDetails: (check: PRCheckDetail, key: string) => void
}

function getPageCheckIdentity(check: PRCheckDetail): string {
  // Why: status contexts can share a workflow run ID but fetch jobs by check name.
  return check.checkRunId != null
    ? `check:${check.checkRunId}`
    : JSON.stringify([check.workflowRunId, check.url, check.name])
}

function groupPageChecks(checks: PageCheck[]): Map<number | undefined, PageCheck[]> {
  const groups = new Map<number | undefined, PageCheck[]>()
  for (const entry of checks) {
    const runId = entry.item.workflowRunId
    const group = groups.get(runId)
    if (group) {
      group.push(entry)
    } else {
      groups.set(runId, [entry])
    }
  }
  return groups
}

function ChecksPageContent({
  sorted,
  detailsByCheckKey,
  requestCheckDetails
}: PageCheckDetails & { sorted: PRCheckDetail[] }): React.JSX.Element | null {
  const t = useTranslate()
  const checks = useMemo(() => assignUniqueListKeys(sorted, getPageCheckIdentity), [sorted])
  const groups = useMemo(() => groupPageChecks(checks), [checks])
  const [selectedKey, setSelectedKey] = useState(() => checks[0]?.key)
  const [navigationOpen, setNavigationOpen] = useState(false)
  const navigationTriggerRef = useRef<HTMLButtonElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const detailsId = useId()
  const headingId = useId()
  const selected = checks.find((entry) => entry.key === selectedKey) ?? checks[0]
  const detailsState = selected ? detailsByCheckKey[selected.key] : undefined
  const lastAutomaticRequest = useRef<{ key: string; cache: typeof detailsByCheckKey } | null>(null)

  useLayoutEffect(() => {
    if (
      !selected ||
      detailsState ||
      (lastAutomaticRequest.current?.key === selected.key &&
        lastAutomaticRequest.current.cache === detailsByCheckKey)
    ) {
      return
    }
    lastAutomaticRequest.current = { key: selected.key, cache: detailsByCheckKey }
    requestCheckDetails(selected.item, selected.key)
  }, [detailsByCheckKey, detailsState, requestCheckDetails, selected])

  if (!selected) {
    return null
  }

  const checksLabel = t('auto.components.PullRequestPage.94d95cf1f7', 'Checks')
  const selectCheck = (key: string): void => {
    setSelectedKey(key)
    if (navigationTriggerRef.current?.getClientRects().length) {
      setNavigationOpen(false)
      window.requestAnimationFrame(() => headingRef.current?.focus())
    } else {
      headingRef.current?.scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <div className="grid min-w-0 rounded-lg border border-border/50 bg-card text-card-foreground shadow-xs @2xl/pr-checks:grid-cols-[clamp(12rem,28%,18rem)_minmax(0,1fr)]">
      <div className="min-w-0 border-b border-border/50 @2xl/pr-checks:border-e @2xl/pr-checks:border-b-0">
        <Collapsible
          open={navigationOpen}
          onOpenChange={setNavigationOpen}
          className="@2xl/pr-checks:sticky @2xl/pr-checks:top-0"
        >
          <CollapsibleTrigger asChild>
            <Button
              ref={navigationTriggerRef}
              type="button"
              variant="ghost-inset"
              size="sm"
              className="group h-11 w-full justify-start @2xl/pr-checks:hidden"
            >
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 text-muted-foreground group-data-[state=open]:rotate-90"
              />
              {checksLabel}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent forceMount className="@max-2xl/pr-checks:data-[state=closed]:hidden">
            <nav
              aria-label={checksLabel}
              className="scrollbar-sleek max-h-64 space-y-3 overflow-y-auto p-2 @2xl/pr-checks:max-h-[min(65vh,36rem)]"
            >
              {[...groups].map(([runId, entries]) => {
                const groupLabel =
                  runId != null
                    ? t('githubChecks.workflowRunId', 'Workflow run {{id}}', {
                        id: runId
                      })
                    : groups.size > 1
                      ? t('githubChecks.otherChecks', 'Other checks')
                      : checksLabel
                return (
                  <div key={runId ?? 'other'}>
                    {(runId != null || groups.size > 1) && (
                      <div className="px-2 pb-1 text-2xs font-semibold text-muted-foreground">
                        {groupLabel}
                      </div>
                    )}
                    <ul aria-label={groupLabel} className="grid gap-0.5">
                      {entries.map(({ item: check, key }) => {
                        const current = key === selected.key
                        const conclusion = checkPresentationKey(check)
                        const Icon =
                          conclusion === 'pending'
                            ? Clock3
                            : (CHECK_ICON[conclusion] ?? CircleDashed)
                        const color = CHECK_COLOR[conclusion] ?? 'text-muted-foreground'
                        return (
                          <li
                            key={key}
                            data-current={current || undefined}
                            className="min-w-0 rounded-md data-[current=true]:bg-accent data-[current=true]:text-accent-foreground"
                          >
                            <Button
                              type="button"
                              variant="ghost-inset"
                              size="menu"
                              aria-controls={detailsId}
                              aria-current={current || undefined}
                              className="h-auto min-h-11 w-full justify-start text-left whitespace-normal @2xl/pr-checks:min-h-8"
                              onClick={() => selectCheck(key)}
                            >
                              <span
                                aria-hidden="true"
                                className={cn('flex shrink-0 items-center', color)}
                              >
                                {conclusion === 'pending' && check.status === 'in_progress' ? (
                                  <LoadingSpinner className="size-3.5" />
                                ) : (
                                  <Icon className="size-3.5" />
                                )}
                              </span>
                              <span
                                className={cn('min-w-0 wrap-anywhere', !current && 'font-normal')}
                              >
                                {check.name}
                              </span>
                              <span className="sr-only">{getCheckStatusLabel(check, t)}</span>
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </nav>
          </CollapsibleContent>
        </Collapsible>
      </div>

      <section id={detailsId} aria-labelledby={headingId} className="min-w-0 px-2 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 px-2 pb-2">
          <h2
            ref={headingRef}
            id={headingId}
            tabIndex={-1}
            className="min-w-0 flex-1 rounded-sm text-sm font-semibold wrap-anywhere focus-visible:outline-1 focus-visible:outline-ring"
          >
            {selected.item.name}
          </h2>
          <CheckActionsLink check={selected.item} details={detailsState?.details} />
        </div>
        <CheckDetailsPanel
          key={selected.key}
          check={selected.item}
          state={detailsState}
          onRetry={() => requestCheckDetails(selected.item, selected.key)}
        />
      </section>
    </div>
  )
}

export function ChecksTabLayouts({
  owner,
  summaryPending,
  loading,
  listLength,
  variant,
  compactHeader,
  actions,
  SummaryIcon,
  summaryColor,
  summaryLabel,
  counts,
  sorted,
  renderCompactCheckRow,
  detailsContextKey,
  detailsByCheckKey,
  requestCheckDetails,
  fixChecksAgentDialog
}: PageCheckDetails & {
  owner?: { checksSummary?: ProviderCheckSummary }
  summaryPending: boolean
  loading: boolean
  listLength: number
  variant: 'compact' | 'page'
  compactHeader: React.JSX.Element
  actions: React.JSX.Element
  SummaryIcon: React.ComponentType<{ className?: string }>
  summaryColor: string
  summaryLabel: string
  counts: ReturnType<typeof getCheckCounts>
  sorted: PRCheckDetail[]
  renderCompactCheckRow: (check: PRCheckDetail) => React.JSX.Element
  detailsContextKey: string
  fixChecksAgentDialog: React.JSX.Element
}): React.JSX.Element {
  const t = useTranslate()
  if (loading && listLength === 0) {
    return <PRChecksTabLoading variant={variant} compactHeader={compactHeader} actions={actions} />
  }
  if (listLength === 0) {
    return (
      <PRCheckEmptyDetails
        owner={owner}
        variant={variant}
        compactHeader={compactHeader}
        actions={actions}
        SummaryIcon={SummaryIcon}
        summaryColor={summaryColor}
        summaryLabel={summaryLabel}
      />
    )
  }
  if (variant === 'page') {
    const countChips = getCheckCountChips(counts, t)
    return (
      <>
        <div className="@container/pr-checks flex min-w-0 flex-col gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-x-3 gap-y-2">
            <div className="flex min-w-0 flex-1 basis-auto items-center gap-3">
              {summaryPending ? (
                <SpinnerFrame>
                  <SummaryIcon className={cn('block size-4', summaryColor)} />
                </SpinnerFrame>
              ) : (
                <SummaryIcon className={cn('size-4 shrink-0', summaryColor)} />
              )}
              <div className="flex min-w-0 flex-wrap items-center gap-x-2">
                <span className="text-[13px] font-medium text-foreground">{summaryLabel}</span>
                {countChips.length > 1 && (
                  <span className="flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
                    {countChips.map((chip, i) => (
                      <React.Fragment key={chip.tone}>
                        {i > 0 && <span aria-hidden="true">·</span>}
                        <span className={CHECK_COLOR[chip.tone]}>{chip.label}</span>
                      </React.Fragment>
                    ))}
                  </span>
                )}
              </div>
            </div>
            {actions}
          </div>
          <ChecksPageContent
            key={detailsContextKey}
            sorted={sorted}
            detailsByCheckKey={detailsByCheckKey}
            requestCheckDetails={requestCheckDetails}
          />
        </div>
        {fixChecksAgentDialog}
      </>
    )
  }
  return (
    <>
      {compactHeader}
      <div className="max-h-[280px] overflow-y-auto p-1 scrollbar-sleek">
        {sorted.map(renderCompactCheckRow)}
      </div>
      {fixChecksAgentDialog}
    </>
  )
}
