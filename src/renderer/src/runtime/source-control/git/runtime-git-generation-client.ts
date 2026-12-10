import { getRepoIdFromWorktreeId } from '../../../../../shared/worktree/id'
import { TEXT_GENERATION_CLIENT_TIMEOUT_MS } from '../../../../../shared/text-generation/text-generation-client-timeout'
import { localizeTextGenerationResult } from '@/lib/text-generation/text-generation-error-copy'
import {
  getRuntimeCommitMessageSettings,
  resolveLocalWorktreePath,
  type RuntimeDiscoverCommitMessageModelsResult,
  type RuntimeGenerateCommitMessageOverrides,
  type RuntimeGenerateCommitMessageResult,
  type RuntimeGeneratePullRequestFieldsOverrides,
  type RuntimeGeneratePullRequestFieldsResult,
  type RuntimeGitContext,
  type RuntimePullRequestGenerationInput
} from './runtime-git-client-context'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '../../rpc/targets/runtime-worktree-selector'

function localGitLocation(context: RuntimeGitContext) {
  return { worktreePath: resolveLocalWorktreePath(context), connectionId: context.connectionId }
}

function localGitGenerationLocation(context: RuntimeGitContext) {
  return {
    ...localGitLocation(context),
    // The workspace suffix is part of the worktree metadata key.
    ...(context.worktreeId ? { worktreeId: context.worktreeId } : {}),
    repoId: context.worktreeId ? getRepoIdFromWorktreeId(context.worktreeId) : undefined
  }
}

function generationOverrides(overrides?: RuntimeGenerateCommitMessageOverrides) {
  return {
    ...(overrides?.sourceControlAiResolvedParams
      ? { sourceControlAiResolvedParams: overrides.sourceControlAiResolvedParams }
      : {}),
    ...(overrides?.sourceControlAi ? { sourceControlAi: overrides.sourceControlAi } : {}),
    ...(overrides?.agentCmdOverrides ? { agentCmdOverrides: overrides.agentCmdOverrides } : {})
  }
}

async function generateGitText<
  Result extends RuntimeGenerateCommitMessageResult | RuntimeGeneratePullRequestFieldsResult,
  Input extends object
>(
  context: RuntimeGitContext,
  method: 'git.generateCommitMessage' | 'git.generatePullRequestFields',
  input: Input,
  overrides: RuntimeGenerateCommitMessageOverrides | undefined,
  generateLocally: (
    args: ReturnType<typeof localGitGenerationLocation> &
      Input &
      RuntimeGenerateCommitMessageOverrides
  ) => Promise<Result>
): Promise<Result> {
  const target = context.target
  const result = await (target.kind === 'local' || !context.worktreeId
    ? generateLocally({
        ...localGitGenerationLocation(context),
        ...input,
        ...generationOverrides(overrides)
      })
    : callRuntimeRpc<Result>(
        target,
        method,
        {
          worktree: toRuntimeWorktreeSelector(context.worktreeId),
          ...input,
          ...getRuntimeCommitMessageSettings(context.target, context.prefs, context.connectionId),
          ...generationOverrides(overrides)
        },
        { timeoutMs: TEXT_GENERATION_CLIENT_TIMEOUT_MS }
      ))
  return localizeTextGenerationResult(result)
}

export function generateRuntimeCommitMessage(
  context: RuntimeGitContext,
  overrides?: RuntimeGenerateCommitMessageOverrides
): Promise<RuntimeGenerateCommitMessageResult> {
  return generateGitText(context, 'git.generateCommitMessage', {}, overrides, (args) =>
    window.api.git.generateCommitMessage(args)
  )
}

export async function discoverRuntimeCommitMessageModels(
  context: RuntimeGitContext,
  agentId: string
): Promise<RuntimeDiscoverCommitMessageModelsResult> {
  const target = context.target
  if (target.kind === 'local' || !context.worktreeId) {
    return window.api.git.discoverCommitMessageModels({
      agentId,
      worktreePath: resolveLocalWorktreePath(context),
      connectionId: context.connectionId
    }) as Promise<RuntimeDiscoverCommitMessageModelsResult>
  }
  return callRuntimeRpc<RuntimeDiscoverCommitMessageModelsResult>(
    target,
    'git.discoverCommitMessageModels',
    {
      worktree: toRuntimeWorktreeSelector(context.worktreeId),
      agentId,
      ...(context.prefs?.agentCmdOverrides
        ? { agentCmdOverrides: context.prefs.agentCmdOverrides }
        : {})
    },
    { timeoutMs: TEXT_GENERATION_CLIENT_TIMEOUT_MS }
  )
}

async function cancelGitTextGeneration(
  context: RuntimeGitContext,
  method: 'git.cancelGenerateCommitMessage' | 'git.cancelGeneratePullRequestFields',
  cancelLocally: (args: ReturnType<typeof localGitLocation>) => Promise<unknown>
): Promise<void> {
  const target = context.target
  if (target.kind === 'local' || !context.worktreeId) {
    await cancelLocally(localGitLocation(context))
    return
  }
  await callRuntimeRpc(
    target,
    method,
    { worktree: toRuntimeWorktreeSelector(context.worktreeId) },
    { timeoutMs: 5_000 }
  )
}

export function cancelRuntimeGenerateCommitMessage(context: RuntimeGitContext): Promise<void> {
  return cancelGitTextGeneration(context, 'git.cancelGenerateCommitMessage', (args) =>
    window.api.git.cancelGenerateCommitMessage(args)
  )
}

export function generateRuntimePullRequestFields(
  context: RuntimeGitContext,
  input: RuntimePullRequestGenerationInput,
  overrides?: RuntimeGeneratePullRequestFieldsOverrides
): Promise<RuntimeGeneratePullRequestFieldsResult> {
  return generateGitText(context, 'git.generatePullRequestFields', input, overrides, (args) =>
    window.api.git.generatePullRequestFields(args)
  )
}

export function cancelRuntimeGeneratePullRequestFields(context: RuntimeGitContext): Promise<void> {
  return cancelGitTextGeneration(context, 'git.cancelGeneratePullRequestFields', (args) =>
    window.api.git.cancelGeneratePullRequestFields(args)
  )
}
