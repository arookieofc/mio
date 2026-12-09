import type { RefObject } from 'react'
import type { TuiAgent } from '../../../shared/agent-launch/catalog/tui-agent'
import type { QuickSubmitOptions } from './composer-state/submission/quick-creation-request'
import type { ComposerStateInput } from './composer-state/workspace-target/composer-target-store'
import { buildComposerCardProps } from './composer-state/card-projection/composer-card-props'
import {
  canResolveFolderSmartGitHubSubmit,
  getInitialAutoManagedWorkspaceName,
  getInitialGitHubPrStartPointSelection,
  getMatchingLinkedTaskSourceContext,
  isExplicitWorkspaceNameInput,
  resolveInitialWorkspaceRunSeed,
  resolveSmartGitHubCreateNames,
  retargetGitHubPrStartPointSelection,
  type ComposerDecisions
} from './composer-state/composer-decisions'
import { useComposerTargetState } from './composer-state/composer-target-state'
import { useComposerExternalSync } from './composer-state/composer-external-sync'
import { useComposerSourceState } from './composer-state/composer-source-state'
import { useComposerSubmitOrchestration } from './composer-state/composer-submit-orchestration'
import { assembleComposerModel } from './composer-state/assemble-composer-model'
import type {
  ComposerCardActionProps,
  ComposerCardSourceProps
} from './composer-state/card-projection/composer-card-contract'

export type UseComposerStateOptions = ComposerStateInput

export type ComposerCardProps = ComposerCardSourceProps & ComposerCardActionProps

export type UseComposerStateResult = {
  cardProps: ComposerCardProps
  composerRef: RefObject<HTMLDivElement | null>
  onComposerNodeChange: (node: HTMLDivElement | null) => void
  promptTextareaRef: RefObject<HTMLTextAreaElement | null>
  nameInputRef: RefObject<HTMLInputElement | null>
  submitQuick: (agent: TuiAgent | null, options?: QuickSubmitOptions) => Promise<void>
  createDisabled: boolean
  selectAddedProjectGroup: (groupId: string) => boolean
  selectAddedProjectRepo: (repoId: string) => void
}

const COMPOSER_DECISIONS: ComposerDecisions = {
  canResolveFolderSmartGitHubSubmit,
  getInitialAutoManagedWorkspaceName,
  getInitialGitHubPrStartPointSelection,
  getMatchingLinkedTaskSourceContext,
  isExplicitWorkspaceNameInput,
  resolveInitialWorkspaceRunSeed,
  resolveSmartGitHubCreateNames,
  retargetGitHubPrStartPointSelection
}

export function useComposerState(options: UseComposerStateOptions): UseComposerStateResult {
  const target = useComposerTargetState(options, COMPOSER_DECISIONS)
  const external = useComposerExternalSync(target)
  const source = useComposerSourceState(target, external)
  const submit = useComposerSubmitOrchestration(target, external, source)
  const model = assembleComposerModel(target, external, source, submit)
  const builtCard = buildComposerCardProps(model)
  const cardProps: ComposerCardProps = builtCard.cardProps
  const { createDisabled } = builtCard
  return {
    cardProps,
    composerRef: model.composerRef,
    onComposerNodeChange: model.handleComposerNodeChange,
    promptTextareaRef: model.promptTextareaRef,
    nameInputRef: model.nameInputRef,
    submitQuick: model.submitQuick,
    createDisabled,
    selectAddedProjectRepo: model.selectAddedProjectRepo,
    selectAddedProjectGroup: model.selectAddedProjectGroup
  }
}
