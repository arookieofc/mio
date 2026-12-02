import React from 'react'
import { ChevronDown, RefreshCw, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/class-names'
import { PRChecksSummaryLineLoading } from '@/components/github/pr-check-tab-loading'
import { LoadingSpinner, SpinnerFrame } from '@/components/ui/LoadingSpinner'
import { translate } from '@/i18n/i18n'
import { useTranslate, type Translate } from '@/i18n/use-translate'

export function buildChecksToolbar(
  {
    variant,
    canUseChecksRepoContext,
    refreshing,
    rerunning,
    fixingChecks,
    canFixBrokenChecks,
    failedChecksCount,
    listLength,
    holdRerunSlot = false,
    onRefresh,
    onFix,
    onRerun
  }: {
    variant: 'compact' | 'page'
    canUseChecksRepoContext: boolean
    refreshing: boolean
    rerunning: boolean
    fixingChecks: boolean
    canFixBrokenChecks: boolean
    failedChecksCount: number
    listLength: number
    /** Cold read: keep the (disabled) Rerun button in place so the refresh button doesn't move. */
    holdRerunSlot?: boolean
    onRefresh: () => void
    onFix: () => void
    onRerun: (failedOnly: boolean) => void
  },
  t: Translate = translate
): {
  refreshAction: React.JSX.Element
  fixBrokenChecksAction: React.JSX.Element | null
  rerunAction: React.JSX.Element | null
  secondaryActions: React.JSX.Element | null
  actions: React.JSX.Element
} {
  const rerunDisabled = !canUseChecksRepoContext || rerunning || listLength === 0
  const refreshAction = (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-toolbar"
          disabled={!canUseChecksRepoContext || refreshing}
          onClick={onRefresh}
          aria-label={t('auto.components.PullRequestPage.5d0f42766d', 'Refresh checks')}
          aria-busy={refreshing}
        >
          <RefreshCw
            aria-hidden="true"
            className={cn('size-3.5', refreshing && 'motion-safe:animate-spin')}
          />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {t('auto.components.PullRequestPage.5d0f42766d', 'Refresh checks')}
      </TooltipContent>
    </Tooltip>
  )
  const fixBrokenChecksAction =
    failedChecksCount > 0 || fixingChecks ? (
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            disabled={!canFixBrokenChecks || fixingChecks}
            aria-busy={fixingChecks}
            onClick={onFix}
          >
            {fixingChecks ? (
              <LoadingSpinner className="size-3" />
            ) : (
              <Wrench aria-hidden="true" className="size-3" />
            )}
            {variant === 'compact'
              ? t('auto.components.PullRequestPage.c808db1dd1', 'Fix checks')
              : t('auto.components.PullRequestPage.a4541fd3db', 'Fix broken checks')}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={6}>
          {t(
            'auto.components.PullRequestPage.0fa8b8faec',
            'Start the default AI agent on these checks'
          )}
        </TooltipContent>
      </Tooltip>
    ) : null
  const rerunAction =
    listLength > 0 || rerunning || holdRerunSlot ? (
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            disabled={rerunDisabled}
            aria-label={t('checks.rerunChecks', 'Rerun checks')}
            aria-busy={rerunning}
          >
            {rerunning ? (
              <LoadingSpinner className="size-3" />
            ) : (
              <RefreshCw aria-hidden="true" className="size-3" />
            )}
            {t('auto.components.PullRequestPage.522d9353e1', 'Rerun')}
            <ChevronDown aria-hidden="true" className="size-3 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem
            disabled={rerunDisabled || failedChecksCount === 0}
            onSelect={() => onRerun(true)}
          >
            <RefreshCw aria-hidden="true" className="size-4" />
            {t('checks.rerunUnsuccessful', 'Rerun unsuccessful')}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={rerunDisabled} onSelect={() => onRerun(false)}>
            <RefreshCw aria-hidden="true" className="size-4" />
            {t('auto.components.PullRequestPage.54cddd1858', 'Rerun all checks')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null
  const secondaryRerunAction = variant === 'page' ? rerunAction : null
  const secondaryActions =
    fixBrokenChecksAction || secondaryRerunAction ? (
      <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
        {fixBrokenChecksAction}
        {secondaryRerunAction}
      </div>
    ) : null
  const actions = (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
      {refreshAction}
      {fixBrokenChecksAction}
      {rerunAction}
    </div>
  )
  return { refreshAction, fixBrokenChecksAction, rerunAction, secondaryActions, actions }
}

export function ChecksCompactHeader({
  SummaryIcon,
  summaryColor,
  summaryLabel,
  counts,
  listLength,
  showSummary = false,
  summaryLoading = false,
  refreshAction,
  rerunAction,
  secondaryActions
}: {
  SummaryIcon: React.ComponentType<{ className?: string }>
  summaryColor: string
  summaryLabel: string
  counts: { pending: number; failing: number; needsAction?: number }
  showSummary?: boolean
  /** Cold read: hold the summary line's slot with a bar so the header keeps its loaded height. */
  summaryLoading?: boolean
  listLength: number
  refreshAction: React.JSX.Element
  rerunAction: React.JSX.Element | null
  secondaryActions: React.JSX.Element | null
}): React.JSX.Element {
  const t = useTranslate()
  const summaryPending = counts.pending > 0 && counts.failing === 0 && !counts.needsAction
  return (
    <div className="border-b border-border/50 px-3 py-2">
      <div className="flex min-w-0 items-start gap-2">
        <div className="flex min-w-0 flex-1 items-start gap-2">
          {summaryPending ? (
            <SpinnerFrame className="mt-0.5">
              <SummaryIcon className={cn('block size-3.5', summaryColor)} />
            </SpinnerFrame>
          ) : (
            <span aria-hidden="true" className="mt-0.5 shrink-0">
              <SummaryIcon className={cn('block size-3.5', summaryColor)} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium leading-5 text-foreground">
              {t('auto.components.PullRequestPage.94d95cf1f7', 'Checks')}
            </div>
            <div role="status" className="wrap-anywhere text-2xs leading-4 text-muted-foreground">
              {listLength > 0 || showSummary ? (
                summaryLabel
              ) : summaryLoading ? (
                <PRChecksSummaryLineLoading />
              ) : null}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {refreshAction}
          {(listLength > 0 || summaryLoading) && rerunAction}
        </div>
      </div>
      {secondaryActions ? (
        <div className="mt-2 flex min-w-0 justify-end">{secondaryActions}</div>
      ) : null}
    </div>
  )
}
