import { PRCheckEmptyDetails } from '@/components/github/pr-check-empty-details'
import { PRChecksTabLoading } from '@/components/github/pr-check-tab-loading'
import { isCompletePRCheckOwner } from '../../../../../shared/github/checks/complete-pr-check-owner'
import {
  useGitHubChecksTab,
  type GitHubChecksTabProps
} from '@/components/github/use-github-checks-tab'
import React, { useCallback, useState } from 'react'
import { cn } from '@/lib/class-names'
import { SpinnerFrame } from '@/components/ui/LoadingSpinner'
import { CHECK_COLOR } from '@/components/right-sidebar/checks-panel/presentation/check-presentation'
import { getGitHubSourceRuntimeHost } from '@/lib/work-items/github/github-source-runtime-context'
import { getBrokenChecks } from '../../../../../shared/source-control/checks/pr-checks-fix-prompt'

import { sortChecksBySeverity } from '../../../../../shared/source-control/checks/pr-check-severity-order'
import {
  getCheckCountChips,
  getCheckCounts,
  getOverallCheckCounts,
  getChecksSummaryLabel
} from '@/components/github/pr-check-counts'
import { getCheckDetailsKey } from '@/components/github/pr-check-presentation'
import { getChecksTabSummaryPresentation } from './checks-tab-summary'
import { renderCheckRow } from './checks-tab-check-row'
import { fixBrokenGitHubChecks } from './checks-tab-actions'
import { GITHUB_ITEM_DIALOG_CHECKS_COPY } from '@/components/github/github-checks-tab-copy'
import { ChecksTabActions, ChecksTabCompactHeader } from './checks-tab-header'
import { useTranslate } from '@/i18n/use-translate'

export function ChecksTab({
  item,
  repoPath,
  repoId,
  sourceContext,
  headSha,
  checks,
  loading,
  variant = 'compact',
  onChecksUpdated
}: GitHubChecksTabProps): React.JSX.Element {
  const t = useTranslate()
  const [fixingChecks, setFixingChecks] = useState(false)
  const {
    checkOwner,
    canUseChecksRepoContext,
    list,
    expandedCheckKey,
    detailsByCheckKey,
    refreshing,
    rerunning,
    handleRefresh,
    handleRerun,
    requestCheckDetails,
    handleToggleCheckDetails
  } = useGitHubChecksTab({
    item,
    checks,
    repoId,
    repoPath,
    headSha,
    sourceContext,
    runtimeHost: getGitHubSourceRuntimeHost(sourceContext),
    onChecksUpdated,
    copy: GITHUB_ITEM_DIALOG_CHECKS_COPY
  })
  const sorted = sortChecksBySeverity(list)
  const failedChecks = getBrokenChecks(list)
  const counts = getCheckCounts(list)
  const overallCounts = getOverallCheckCounts(list, checkOwner)
  const summaryLabel = getChecksSummaryLabel(list, checkOwner, t)
  const { SummaryIcon, summaryColor } = getChecksTabSummaryPresentation(overallCounts)
  const canFixBrokenChecks = Boolean((repoId ?? item.repoId) && failedChecks.length > 0)

  const handleFixBrokenChecks = useCallback(async (): Promise<void> => {
    await fixBrokenGitHubChecks({
      item,
      repoId,
      fixingChecks,
      failedChecksLength: failedChecks.length,
      list,
      setFixingChecks
    })
  }, [failedChecks.length, fixingChecks, item, list, repoId])

  const { refreshAction, rerunAction, secondaryActions, actions } = ChecksTabActions({
    variant,
    canUseChecksRepoContext,
    refreshing,
    rerunning,
    fixingChecks,
    canFixBrokenChecks,
    failedChecksLength: failedChecks.length,
    listLength: list.length,
    holdRerunSlot: loading && list.length === 0,
    onRefresh: () => {
      void handleRefresh()
    },
    onRerun: (failedOnly) => {
      void handleRerun(failedOnly)
    },
    onFix: () => {
      void handleFixBrokenChecks()
    },
    t
  })
  const compactHeader = (
    <ChecksTabCompactHeader
      SummaryIcon={SummaryIcon}
      summaryColor={summaryColor}
      counts={overallCounts}
      showSummary={isCompletePRCheckOwner(checkOwner)}
      summaryLoading={loading && list.length === 0}
      summaryLabel={summaryLabel}
      listLength={list.length}
      refreshAction={refreshAction}
      rerunAction={rerunAction}
      secondaryActions={secondaryActions}
    />
  )

  if (loading && list.length === 0) {
    return <PRChecksTabLoading variant={variant} compactHeader={compactHeader} actions={actions} />
  }
  if (list.length === 0) {
    return (
      <PRCheckEmptyDetails
        dialog
        owner={checkOwner}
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
      <div className="flex flex-col gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {overallCounts.pending > 0 && overallCounts.failing === 0 ? (
            <SpinnerFrame>
              <SummaryIcon className={cn('block size-4', summaryColor)} />
            </SpinnerFrame>
          ) : (
            <SummaryIcon className={cn('size-4 shrink-0', summaryColor)} />
          )}
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-[13px] font-medium text-foreground">{summaryLabel}</span>
            {countChips.length > 1 && (
              <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                {countChips.map((chip, i) => (
                  <React.Fragment key={chip.tone}>
                    {i > 0 && <span className="opacity-40">·</span>}
                    <span className={CHECK_COLOR[chip.tone]}>{chip.label}</span>
                  </React.Fragment>
                ))}
              </span>
            )}
          </div>
          {actions}
        </div>
        <div className="overflow-hidden rounded-lg border border-border/50 bg-card/50 shadow-xs">
          {sorted.map((check, index) => (
            <div
              key={getCheckDetailsKey(check)}
              className={cn(index > 0 && 'border-t border-border/40')}
            >
              {renderCheckRow({
                check,
                variant,
                expandedCheckKey,
                detailsByCheckKey,
                onToggle: handleToggleCheckDetails,
                requestCheckDetails
              })}
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <>
      {compactHeader}
      <div className="max-h-[280px] overflow-y-auto p-1 scrollbar-sleek">
        {sorted.map((check) =>
          renderCheckRow({
            check,
            variant,
            expandedCheckKey,
            detailsByCheckKey,
            onToggle: handleToggleCheckDetails,
            requestCheckDetails
          })
        )}
      </div>
    </>
  )
}
