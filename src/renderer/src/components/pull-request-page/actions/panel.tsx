import React, { useCallback, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  ChevronDown,
  CircleDot,
  ExternalLink,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { useAppStore } from '@/store/index'
import { getGitHubRepoRoutingTarget } from '@/lib/work-items/github/github-source-runtime-context'
import { presentGitHubPRMergeState } from '@/components/github/github-pr-merge-state'
import { resolveGitHubPRMergeMethods } from '../../../../../shared/github/pull-requests/merge/pull-request-merge-methods'
import { resolvePullRequestRepo } from '@/components/github/github-work-item-identity'
import { useTranslate } from '@/i18n/use-translate'
import { getPullRequestMergeMethodLabel } from '@/components/github/pull-request-confirmation-copy'
import type { GitHubPRMergeMethod } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { PullRequestPageProjectOrigin } from '../page-types'
import { changePullRequestState, mergePullRequest, setPullRequestAutoMerge } from './merge-actions'
import { setPullRequestDraft } from './draft-actions'
import { MergeReadiness } from './merge-readiness'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

async function runAction(
  actionInProgress: React.RefObject<boolean>,
  action: () => Promise<void>
): Promise<void> {
  // The mutation helpers set their pending state after confirmation.
  if (actionInProgress.current) {
    return
  }
  actionInProgress.current = true
  try {
    await action()
  } finally {
    actionInProgress.current = false
  }
}

export function PRActionsPanel({
  item,
  headSha,
  repoPath,
  repoId,
  sourceContext,
  projectOrigin,
  localState,
  onStateChange,
  onMutated
}: {
  item: GitHubWorkItem
  /** Head from the loaded details; falls back to the list item's head. */
  headSha: string | undefined
  repoPath: string | null
  repoId: string | null
  sourceContext?: TaskSourceContext | null
  projectOrigin: PullRequestPageProjectOrigin | undefined
  localState: GitHubWorkItem['state']
  onStateChange: (state: GitHubWorkItem['state']) => void
  onMutated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [statePending, setStatePending] = useState(false)
  const [mergePending, setMergePending] = useState(false)
  const [draftPending, setDraftPending] = useState(false)
  const [mergeChoice, setMergeChoice] = useState<{ url: string; method: GitHubPRMergeMethod }>()
  const actionInProgress = useRef(false)
  const patchWorkItem = useAppStore((s) => s.patchWorkItem)
  const patchProjectRowContent = useAppStore((s) => s.patchProjectRowContent)
  const confirm = useConfirmationDialog()
  const actionItem = { ...item, state: localState }
  const mergePresentation = presentGitHubPRMergeState(actionItem, t)
  const { directMergeAvailable, autoMergeAction } = mergePresentation
  const mergeMethods = resolveGitHubPRMergeMethods(actionItem.mergeMethodSettings)
  const allowedMethods = mergeMethods.methods.filter(
    (method) => item.mergeMethodSettings?.allowedMethods[method] !== false
  )
  const selectedMethod =
    mergeChoice?.url === item.url && allowedMethods.includes(mergeChoice.method)
      ? mergeChoice.method
      : allowedMethods[0]
  const autoMergeUsesMethod = autoMergeAction?.kind === 'enable' && item.mergeQueueRequired !== true
  const autoMergeMethod = autoMergeUsesMethod ? selectedMethod : mergeMethods.defaultMethod
  const mergeUsesMethod = directMergeAvailable || autoMergeUsesMethod
  const mergeTarget = useAppStore(
    useShallow((s) => getGitHubRepoRoutingTarget(s, item.repoId ?? repoId ?? null, sourceContext))
  )
  const prRepo = resolvePullRequestRepo(item, projectOrigin)
  const canMutateWithRepoContext =
    !!repoPath || !!projectOrigin || mergeTarget.kind === 'environment'
  const canMutateState = localState !== 'merged' && canMutateWithRepoContext
  const nextState: 'open' | 'closed' = localState === 'closed' ? 'open' : 'closed'
  const canMergeWithRepoContext = !!repoPath || mergeTarget.kind === 'environment'
  const pending = statePending || mergePending || draftPending
  const mergeDisabled = !canMergeWithRepoContext || pending || !directMergeAvailable
  const autoMergeDisabled =
    !canMergeWithRepoContext || pending || (autoMergeUsesMethod && !selectedMethod)
  const canChangeDraft = canMergeWithRepoContext && !pending

  const patchProjectRowIfNeeded = useCallback(
    (state: GitHubWorkItem['state']) => {
      if (!projectOrigin) {
        return
      }
      patchProjectRowContent(projectOrigin.cacheKey, projectOrigin.projectItemId, { state })
    },
    [patchProjectRowContent, projectOrigin]
  )

  const applyStatePatch = useCallback(
    (state: GitHubWorkItem['state']) => {
      onStateChange(state)
      patchWorkItem(item.id, { state }, item.repoId, { sourceContext })
      patchProjectRowIfNeeded(state)
    },
    [item.id, item.repoId, onStateChange, patchProjectRowIfNeeded, patchWorkItem, sourceContext]
  )

  const updateDraft = (draft: boolean): Promise<void> =>
    runAction(actionInProgress, () =>
      setPullRequestDraft({
        canMutate: canChangeDraft,
        draftPending,
        draft,
        item,
        repoPath,
        repoId,
        sourceContext,
        prRepo,
        confirm,
        setDraftPending,
        applyStatePatch,
        onMutated
      })
    )

  const updateState = (): Promise<void> =>
    runAction(actionInProgress, () =>
      changePullRequestState({
        canMutateState: canMutateState && !pending,
        statePending,
        nextState,
        localState,
        item,
        repoPath,
        repoId,
        sourceContext,
        projectOrigin,
        prRepo,
        confirm,
        setStatePending,
        applyStatePatch,
        onMutated
      })
    )

  const mergeSelectedMethod = (method: GitHubPRMergeMethod): Promise<void> =>
    runAction(actionInProgress, () =>
      mergePullRequest({
        mergeDisabled,
        method,
        item,
        expectedHeadSha: headSha ?? item.headSha ?? null,
        repoPath,
        repoId,
        sourceContext,
        prRepo,
        mergeTarget,
        confirm,
        setMergePending,
        applyStatePatch,
        onMutated
      })
    )

  const updateAutoMerge = (): Promise<void> =>
    runAction(actionInProgress, () =>
      setPullRequestAutoMerge({
        canMergeWithRepoContext: !autoMergeDisabled,
        autoMergeAction,
        method: autoMergeMethod,
        item,
        repoPath,
        repoId,
        sourceContext,
        prRepo,
        mergeTarget,
        confirm,
        setMergePending,
        onMutated
      })
    )

  const primaryAutoMerge = directMergeAvailable ? null : autoMergeAction
  const mergeLabel =
    primaryAutoMerge?.label ??
    (directMergeAvailable && selectedMethod && selectedMethod !== 'merge'
      ? getPullRequestMergeMethodLabel(selectedMethod, t)
      : t('auto.components.PullRequestPage.mergePullRequest', 'Merge pull request'))
  const mergeOptionsLabel = t('auto.components.PullRequestPage.mergeOptions', 'Merge options')
  const showMethodOptions = canMergeWithRepoContext && mergeUsesMethod && allowedMethods.length > 1

  return (
    <section
      aria-label={t('auto.components.PullRequestPage.mergeStatus', 'Merge status')}
      className="min-w-0 rounded-xl border border-border bg-card text-card-foreground shadow-xs"
    >
      <MergeReadiness item={actionItem} presentation={mergePresentation} />

      <div aria-busy={pending} className="space-y-2 border-t border-border px-4 py-3">
        {localState !== 'merged' &&
          (localState === 'closed' ? !canMutateState : !canMergeWithRepoContext) && (
            <p className="text-xs text-muted-foreground">
              {localState === 'open'
                ? t(
                    'auto.components.PullRequestPage.mergeConnectionRequired',
                    'Merging here requires a repository connection.'
                  )
                : t(
                    'auto.components.PullRequestPage.stateConnectionRequired',
                    'Changing this pull request’s status here requires a repository connection.'
                  )}
            </p>
          )}
        {localState === 'open' && canMergeWithRepoContext && mergeUsesMethod && !selectedMethod && (
          <p className="text-xs text-muted-foreground">
            {t(
              'auto.components.PullRequestPage.noMergeMethods',
              'The repository has no available merge method for this pull request.'
            )}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {localState === 'open' && (
              <ButtonGroup className="max-w-full">
                <Button
                  type="button"
                  size="sm"
                  variant={primaryAutoMerge?.kind === 'disable' ? 'outline' : 'default'}
                  className="h-auto min-h-8 min-w-0 shrink whitespace-normal"
                  disabled={primaryAutoMerge ? autoMergeDisabled : mergeDisabled || !selectedMethod}
                  onClick={() => {
                    if (primaryAutoMerge) {
                      void updateAutoMerge()
                    } else if (selectedMethod) {
                      void mergeSelectedMethod(selectedMethod)
                    }
                  }}
                >
                  {mergePending ? <LoadingSpinner /> : <GitMerge aria-hidden="true" />}
                  {mergeLabel}
                </Button>
                {canMergeWithRepoContext && (
                  <DropdownMenu modal={false}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="secondary"
                            className="h-auto min-h-8"
                            aria-label={mergeOptionsLabel}
                            disabled={pending}
                          >
                            <ChevronDown aria-hidden="true" />
                          </Button>
                        </DropdownMenuTrigger>
                      </TooltipTrigger>
                      <TooltipContent side="top" sideOffset={4}>
                        {mergeOptionsLabel}
                      </TooltipContent>
                    </Tooltip>
                    <DropdownMenuContent align="end">
                      {showMethodOptions && (
                        <>
                          <DropdownMenuLabel>
                            {t('auto.components.PullRequestPage.mergeMethod', 'Merge method')}
                          </DropdownMenuLabel>
                          <DropdownMenuRadioGroup value={selectedMethod}>
                            {allowedMethods.map((method) => (
                              <DropdownMenuRadioItem
                                key={method}
                                value={method}
                                onSelect={() => setMergeChoice({ url: item.url, method })}
                              >
                                {getPullRequestMergeMethodLabel(method, t)}
                              </DropdownMenuRadioItem>
                            ))}
                          </DropdownMenuRadioGroup>
                          <DropdownMenuSeparator />
                        </>
                      )}
                      {directMergeAvailable && autoMergeAction && (
                        <DropdownMenuItem
                          disabled={autoMergeDisabled}
                          onSelect={() => void updateAutoMerge()}
                        >
                          <GitMerge aria-hidden="true" />
                          {autoMergeAction.label}
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        disabled={!canChangeDraft}
                        onSelect={() => void updateDraft(true)}
                      >
                        <GitPullRequestDraft aria-hidden="true" />
                        {t('auto.components.PullRequestPage.convertToDraft', 'Convert to draft')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </ButtonGroup>
            )}
            {localState === 'draft' && (
              <Button
                type="button"
                size="sm"
                disabled={!canChangeDraft}
                onClick={() => void updateDraft(false)}
              >
                {draftPending ? <LoadingSpinner /> : <GitPullRequest aria-hidden="true" />}
                {t('auto.components.PullRequestPage.readyForReview', 'Ready for review')}
              </Button>
            )}
            {localState !== 'merged' && (
              <Button
                type="button"
                size="sm"
                variant={nextState === 'closed' ? 'ghost-muted' : 'default'}
                disabled={!canMutateState || pending}
                onClick={() => void updateState()}
              >
                {statePending ? (
                  <LoadingSpinner />
                ) : nextState === 'closed' ? (
                  <GitPullRequestClosed aria-hidden="true" />
                ) : (
                  <CircleDot aria-hidden="true" />
                )}
                {nextState === 'closed'
                  ? t('auto.components.PullRequestPage.96d013ed28', 'Close pull request')
                  : t('auto.components.PullRequestPage.9d5425918e', 'Reopen PR')}
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="link-muted"
            size="inlineText"
            onClick={() => openAppHttpLink(item.url)}
          >
            {t('auto.components.PullRequestPage.8ecda455a0', 'Open on GitHub')}
            <ExternalLink aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  )
}
