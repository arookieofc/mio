import { useEffect } from 'react'
import { shouldHydratePullRequestGenerationResult } from '@/store/slices/hosted-review/generation/pull-request-generation'
import type {
  PullRequestGenerationRecord,
  PullRequestGenerationSlice
} from '@/store/slices/hosted-review/generation/pull-request-generation-state'
import type { UseCreatePullRequestDialogFieldsOptions } from './create-pull-request-dialog-field-model'
import { useCreatePullRequestDialogFields } from './useCreatePullRequestDialogFields'
import { useHostedReviewStackParent } from '../provider-actions/useHostedReviewStackParent'

type HostedReviewComposerFieldsInput = {
  activePullRequestGenerationKey: string | null
  activePullRequestGenerationRecord: PullRequestGenerationRecord | null
  updatePullRequestGenerationRecord: PullRequestGenerationSlice['updatePullRequestGenerationRecord']
  fields: Omit<UseCreatePullRequestDialogFieldsOptions, 'generation'> & {
    generation: Pick<
      NonNullable<UseCreatePullRequestDialogFieldsOptions['generation']>,
      'seedRestoreKey' | 'onSeedRestored' | 'onGenerate' | 'onCancelGenerate'
    >
  }
  stackParent: Omit<Parameters<typeof useHostedReviewStackParent>[0], 'base' | 'repoDefaultBase'>
}

export function useHostedReviewComposerFields({
  activePullRequestGenerationKey,
  activePullRequestGenerationRecord,
  updatePullRequestGenerationRecord,
  fields,
  stackParent
}: HostedReviewComposerFieldsInput) {
  const { generation, ...fieldOptions } = fields
  const state = useCreatePullRequestDialogFields({
    ...fieldOptions,
    generation: {
      generating: activePullRequestGenerationRecord?.status === 'running',
      generateError: activePullRequestGenerationRecord?.error ?? null,
      seed:
        activePullRequestGenerationRecord?.editedFields?.fields ??
        activePullRequestGenerationRecord?.seed ??
        null,
      seedFieldRevisions:
        activePullRequestGenerationRecord?.editedFields?.revisions ??
        activePullRequestGenerationRecord?.seedFieldRevisions ??
        null,
      ...generation
    }
  })
  const stackParentReview = useHostedReviewStackParent({
    ...stackParent,
    enabled: stackParent.enabled && state.stackedCreationSupported,
    base: state.base,
    repoDefaultBase: state.repoDefaultBaseRef
  })
  const { applyGeneratedFields, initializedFromEligibility } = state
  useEffect(() => {
    if (
      !activePullRequestGenerationKey ||
      !activePullRequestGenerationRecord ||
      activePullRequestGenerationRecord.status !== 'succeeded' ||
      !activePullRequestGenerationRecord.result ||
      activePullRequestGenerationRecord.hydrated ||
      !initializedFromEligibility
    ) {
      return
    }
    if (!shouldHydratePullRequestGenerationResult({ record: activePullRequestGenerationRecord })) {
      return
    }
    applyGeneratedFields(
      activePullRequestGenerationRecord.result,
      activePullRequestGenerationRecord.seedFieldRevisions
    )
    updatePullRequestGenerationRecord(activePullRequestGenerationKey, (record) => {
      if (
        !record ||
        record.context.requestId !== activePullRequestGenerationRecord.context.requestId
      ) {
        return null
      }
      return { ...record, hydrated: true }
    })
  }, [
    activePullRequestGenerationKey,
    activePullRequestGenerationRecord,
    applyGeneratedFields,
    initializedFromEligibility,
    updatePullRequestGenerationRecord
  ])
  return {
    prAiGenerationEnabled: state.aiGenerationEnabled,
    prBase: state.base,
    setPrBase: state.setBase,
    prTitle: state.title,
    setPrTitle: state.setTitle,
    prImageUploadPending: state.imageUploadPending,
    prImageUploadPendingRef: state.imageUploadPendingRef,
    onPrImageUploadPending: state.onImageUploadPending,
    prBody: state.body,
    setPrBody: state.setBody,
    prDraft: state.draft,
    setPrDraft: state.setDraft,
    prFieldRevisions: state.fieldRevisions,
    prFieldsAreSeedPlaceholders: state.fieldsAreSeedPlaceholders,
    prStackedCreationSupported: state.stackedCreationSupported,
    prRepoDefaultBaseRef: state.repoDefaultBaseRef,
    prBaseQuery: state.baseQuery,
    setPrBaseQuery: state.setBaseQuery,
    prBaseResults: state.baseResults,
    setPrBaseResults: state.setBaseResults,
    prBaseSearchPending: state.baseSearchPending,
    prBaseSearchError: state.baseSearchError,
    prGenerating: state.generating,
    prGenerateError: state.generateError,
    prGenerateDisabled: state.generateDisabled,
    prGenerateDisabledReason: state.generateDisabledReason,
    handleGeneratePullRequestFields: state.handleGenerate,
    handleCancelGeneratePullRequestFields: state.handleCancelGenerate,
    applyGeneratedPullRequestFields: state.applyGeneratedFields,
    pullRequestFieldsInitialized: state.initializedFromEligibility,
    stackParentReview
  }
}
