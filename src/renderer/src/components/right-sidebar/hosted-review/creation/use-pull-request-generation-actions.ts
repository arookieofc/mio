import { getRepoExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { getWorkspaceJiraIssueKey } from '../../../../../../shared/jira/jira-review-title'
import type { HostedReviewProvider } from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { normalizeHostedReviewBaseRef as stripBaseRef } from '../../../../../../shared/source-control/hosted-review/hosted-review-refs'
import { useCallback } from 'react'
import { resolveWorktreeGitCopyNow } from '@/lib/workspace/ownership/worktree-git-copy'
import { useLatestHandler } from '@/lib/use-latest-handler'
import {
  cancelRuntimeGeneratePullRequestFields,
  generateRuntimePullRequestFields
} from '@/runtime/source-control/git/runtime-git-generation-client'
import type { RuntimeGeneratePullRequestFieldsOverrides } from '@/runtime/source-control/git/runtime-git-client-context'
import { useAppStore } from '@/store/index'
import {
  createRunningPullRequestGenerationRecord,
  markPullRequestGenerationTerminalSeedRestored,
  resolvePullRequestGenerationCancel,
  resolvePullRequestGenerationFailure,
  resolvePullRequestGenerationSuccess
} from '@/store/slices/hosted-review/generation/pull-request-generation'
import type {
  PullRequestGenerationContext,
  PullRequestGenerationRecord,
  PullRequestGenerationRecords,
  PullRequestGenerationSlice
} from '@/store/slices/hosted-review/generation/pull-request-generation-state'
import type { PullRequestGenerationOptions } from '@/store/slices/hosted-review/generation/pull-request-generation-auto-submit'
import type { PullRequestGenerationOutcome } from './create-pull-request-dialog-field-model'
import { settlePullRequestGenerationRequest } from './pull-request-generation-request-outcome'

type PullRequestGenerationActionsInput = Pick<
  PullRequestGenerationSlice,
  | 'allocatePullRequestGenerationRequestId'
  | 'setPullRequestGenerationRecord'
  | 'updatePullRequestGenerationRecord'
> & {
  activePullRequestGenerationKey: string | null
  activePullRequestGenerationRecord: PullRequestGenerationRecord | null
  activeWorktreeId: string | null
  activeWorktreePath: string | null
  branch: string
  cancelGenerationRecords?: PullRequestGenerationRecords
  copyHostId?: Parameters<typeof resolveWorktreeGitCopyNow>[1]
  getFallbackConnectionId: () => string | undefined
  getUseTemplate: () => boolean
  handleBranchChanged: (
    generationKey: string,
    context: PullRequestGenerationContext
  ) => void | Promise<void>
  hostedReviewCreateProvider: HostedReviewProvider
  ownerTarget: PullRequestGenerationContext['runtimeTarget'] | null
  preserveRequiresPushBeforeCreate?: boolean
  repo: {
    id: string
    connectionId?: string | null
    executionHostId?: string | null
  } | null
}

export function usePullRequestGenerationActions({
  activePullRequestGenerationKey,
  activePullRequestGenerationRecord,
  activeWorktreeId,
  activeWorktreePath,
  allocatePullRequestGenerationRequestId,
  branch,
  cancelGenerationRecords,
  copyHostId,
  getFallbackConnectionId,
  getUseTemplate,
  handleBranchChanged,
  hostedReviewCreateProvider,
  ownerTarget,
  preserveRequiresPushBeforeCreate = false,
  repo,
  setPullRequestGenerationRecord,
  updatePullRequestGenerationRecord
}: PullRequestGenerationActionsInput) {
  const readFallbackConnectionId = useLatestHandler(getFallbackConnectionId)
  const readUseTemplate = useLatestHandler(getUseTemplate)
  const branchChanged = useLatestHandler(handleBranchChanged)
  const handleGeneratePullRequestFieldsForActive = useCallback(
    async (
      fields: Parameters<typeof createRunningPullRequestGenerationRecord>[1],
      fieldRevisions: Parameters<typeof createRunningPullRequestGenerationRecord>[2],
      overrides?: RuntimeGeneratePullRequestFieldsOverrides,
      options?: PullRequestGenerationOptions
    ): Promise<PullRequestGenerationOutcome | undefined> => {
      if (
        !repo ||
        !ownerTarget ||
        !activePullRequestGenerationKey ||
        !activeWorktreePath ||
        !branch
      ) {
        return undefined
      }
      const generationKey = activePullRequestGenerationKey
      if (
        useAppStore.getState().pullRequestGenerationRecords[generationKey]?.status === 'running'
      ) {
        return undefined
      }
      const useTemplate = readUseTemplate()
      const requestId = allocatePullRequestGenerationRequestId()
      const copy = activeWorktreeId ? resolveWorktreeGitCopyNow(activeWorktreeId, copyHostId) : null
      const context: PullRequestGenerationContext = {
        worktreeId: activeWorktreeId,
        worktreePath: activeWorktreePath,
        connectionId: copy ? copy.connectionId : readFallbackConnectionId(),
        ownerHostId: copy?.hostId ?? null,
        jiraIssueKey:
          (hostedReviewCreateProvider === 'github' || hostedReviewCreateProvider === 'gitlab') &&
          activeWorktreeId
            ? getWorkspaceJiraIssueKey(
                useAppStore
                  .getState()
                  .getKnownWorktreeById(activeWorktreeId, getRepoExecutionHostId(repo))
              )
            : null,
        requestId,
        repoId: repo.id,
        branch,
        runtimeTarget: copy?.transport ?? ownerTarget
      }
      const seed = { ...fields }
      const previousRequiresPushBeforeCreate =
        preserveRequiresPushBeforeCreate &&
        useAppStore.getState().pullRequestGenerationRecords[generationKey]
          ?.requiresPushBeforeCreate === true
      const runningRecord = createRunningPullRequestGenerationRecord(
        context,
        seed,
        fieldRevisions,
        options?.autoSubmit
      )
      setPullRequestGenerationRecord(
        generationKey,
        previousRequiresPushBeforeCreate
          ? { ...runningRecord, requiresPushBeforeCreate: true }
          : runningRecord
      )

      const request = (async (): Promise<void> => {
        try {
          const result = await generateRuntimePullRequestFields(
            {
              target: context.runtimeTarget,
              prefs: useAppStore.getState().settings,
              worktreeId: context.worktreeId,
              worktreePath: context.worktreePath,
              connectionId: context.connectionId
            },
            {
              base: stripBaseRef(seed.base.trim()),
              title: seed.title,
              body: seed.body,
              draft: seed.draft,
              provider: hostedReviewCreateProvider,
              useTemplate
            },
            overrides
          )
          if (result.branchChangedByPreparation) {
            await branchChanged(generationKey, context)
          }
          if (result.success) {
            useAppStore.getState().recordFeatureInteraction('ai-pr-generation')
          }
          updatePullRequestGenerationRecord(generationKey, (record) => {
            if (!result.success) {
              return resolvePullRequestGenerationFailure({
                record,
                requestId,
                canceled: result.canceled,
                error: result.canceled ? null : result.error
              })
            }
            return resolvePullRequestGenerationSuccess({
              record,
              requestId,
              result: {
                base: stripBaseRef(result.fields.base),
                title: result.fields.title,
                body: result.fields.body,
                draft: result.fields.draft
              }
            })
          })
        } catch (error) {
          updatePullRequestGenerationRecord(generationKey, (record) =>
            resolvePullRequestGenerationFailure({
              record,
              requestId,
              error:
                error instanceof Error ? error.message : 'Failed to generate pull request details'
            })
          )
        }
      })()
      return await settlePullRequestGenerationRequest(generationKey, requestId, request)
    },
    [
      activePullRequestGenerationKey,
      activeWorktreeId,
      activeWorktreePath,
      allocatePullRequestGenerationRequestId,
      branch,
      branchChanged,
      copyHostId,
      hostedReviewCreateProvider,
      ownerTarget,
      preserveRequiresPushBeforeCreate,
      readFallbackConnectionId,
      readUseTemplate,
      repo,
      setPullRequestGenerationRecord,
      updatePullRequestGenerationRecord
    ]
  )
  const handleCancelGeneratePullRequestFieldsForActive = useCallback((): void => {
    if (!activePullRequestGenerationKey) {
      return
    }
    const record = cancelGenerationRecords
      ? cancelGenerationRecords[activePullRequestGenerationKey]
      : useAppStore.getState().pullRequestGenerationRecords[activePullRequestGenerationKey]
    if (!record || record.status !== 'running') {
      return
    }
    const generationKey = activePullRequestGenerationKey
    updatePullRequestGenerationRecord(generationKey, (current) => {
      if (!current || current.context.requestId !== record.context.requestId) {
        return null
      }
      return resolvePullRequestGenerationCancel(current)
    })
    void cancelRuntimeGeneratePullRequestFields({
      target: record.context.runtimeTarget,
      worktreeId: record.context.worktreeId,
      worktreePath: record.context.worktreePath,
      connectionId: record.context.connectionId
    }).catch((error) => {
      updatePullRequestGenerationRecord(generationKey, (current) => {
        if (!current || current.context.requestId !== record.context.requestId) {
          return null
        }
        return {
          ...current,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Failed to stop pull request generation',
          hydrated: false
        }
      })
    })
  }, [activePullRequestGenerationKey, cancelGenerationRecords, updatePullRequestGenerationRecord])
  const handlePullRequestGenerationSeedRestored = useCallback((): void => {
    if (!activePullRequestGenerationKey || !activePullRequestGenerationRecord) {
      return
    }
    const requestId = activePullRequestGenerationRecord.context.requestId
    updatePullRequestGenerationRecord(activePullRequestGenerationKey, (record) =>
      markPullRequestGenerationTerminalSeedRestored({ record, requestId })
    )
  }, [
    activePullRequestGenerationKey,
    activePullRequestGenerationRecord,
    updatePullRequestGenerationRecord
  ])
  return {
    handleGeneratePullRequestFieldsForActive,
    handleCancelGeneratePullRequestFieldsForActive,
    handlePullRequestGenerationSeedRestored
  }
}
