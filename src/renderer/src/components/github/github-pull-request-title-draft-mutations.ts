import { getGitHubMutationTarget } from './github-work-item-mutation-target'
import { useAppStore } from '@/store'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { assertRuntimeEnvironmentCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import {
  GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY,
  GITHUB_MARK_PR_DRAFT_UPDATE_REQUIRED_MESSAGE,
  GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY,
  GITHUB_MARK_PR_READY_UPDATE_REQUIRED_MESSAGE
} from '../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import { gitHubSlugApiForTarget } from '@/runtime/repository-github/github-slug-owner-api'
import {
  getGitHubRepoRoutingTarget,
  getGitHubRuntimeRepoId
} from '@/lib/work-items/github/github-source-runtime-context'
import { taskSourceRuntimeTarget } from '@/lib/work-items/task-source-runtime-target'
import type { GitHubWorkItemProjectOrigin } from '@/components/github/github-work-item-identity'
import { notifyWorkItemDetailsMutation } from '@/components/github/github-work-item-comment-mutations'
import { githubProjectHost } from '../../../../shared/github/projects/project-identity'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../shared/github/repositories/repository-identity'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'

export async function runPullRequestTitleUpdate(args: {
  repoPath: string | null
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  projectOrigin: GitHubWorkItemProjectOrigin | undefined
  number: number
  prRepo?: GitHubOwnerRepo | null
  title: string
}): Promise<void> {
  if (args.projectOrigin) {
    const target =
      args.sourceContext?.provider === 'github'
        ? taskSourceRuntimeTarget(args.sourceContext)
        : getGitHubMutationTarget(args.repoId, args.projectOrigin)
    const res = await gitHubSlugApiForTarget(target).updatePullRequestBySlug({
      owner: args.projectOrigin.owner,
      repo: args.projectOrigin.repo,
      host: githubProjectHost(args.projectOrigin.host),
      number: args.number,
      updates: { title: args.title },
      wakeWslDistro: true
    })
    if (!res.ok) {
      throw new Error(res.error.message)
    }
    if (target.kind === 'environment') {
      notifyWorkItemDetailsMutation(
        {
          repoPath: args.repoPath ?? '',
          repoId: args.repoId ?? undefined,
          sourceContext: args.sourceContext,
          type: 'pr',
          number: args.number
        },
        { local: false }
      )
    }
    return
  }
  const target = getGitHubRepoRoutingTarget(useAppStore.getState(), args.repoId, args.sourceContext)
  if (!args.repoPath && target.kind !== 'environment') {
    throw new Error('No repo context available for this pull request.')
  }
  const updated =
    target.kind === 'environment'
      ? await callRuntimeRpc<boolean>(
          target,
          'github.updatePRTitle',
          {
            repo: getGitHubRuntimeRepoId(args.sourceContext, args.repoId ?? ''),
            prNumber: args.number,
            title: args.title,
            prRepo: args.prRepo ?? null
          },
          { timeoutMs: 30_000 }
        )
      : await window.api.gh.updatePRTitle({
          repoPath: args.repoPath ?? '',
          repoId: args.repoId ?? undefined,
          prNumber: args.number,
          title: args.title,
          prRepo: args.prRepo ?? null
        })
  if (!updated) {
    throw new Error('Failed to update pull request title.')
  }
  if (target.kind === 'environment') {
    notifyWorkItemDetailsMutation(
      {
        repoPath: args.repoPath ?? '',
        repoId: args.repoId ?? undefined,
        sourceContext: args.sourceContext,
        type: 'pr',
        number: args.number
      },
      { local: false }
    )
  }
}

export async function runPullRequestDraftUpdate(args: {
  repoPath: string | null
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  number: number
  prRepo?: GitHubOwnerRepo | null
  draft: boolean
}): Promise<void> {
  const target = getGitHubRepoRoutingTarget(useAppStore.getState(), args.repoId, args.sourceContext)
  if (!args.repoPath && target.kind !== 'environment') {
    throw new Error('No repo context available for this pull request.')
  }
  const localArgs = {
    repoPath: args.repoPath ?? '',
    repoId: args.repoId ?? undefined,
    sourceContext: args.sourceContext,
    prNumber: args.number,
    prRepo: args.prRepo ?? null
  }
  let res: Awaited<ReturnType<typeof window.api.gh.markPRDraft>>
  if (target.kind === 'environment') {
    await assertRuntimeEnvironmentCapability(
      target.environmentId,
      args.draft
        ? GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY
        : GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY,
      args.draft
        ? GITHUB_MARK_PR_DRAFT_UPDATE_REQUIRED_MESSAGE
        : GITHUB_MARK_PR_READY_UPDATE_REQUIRED_MESSAGE
    )
    res = await callRuntimeRpc<typeof res>(
      target,
      args.draft ? 'github.markPRDraft' : 'github.markPRReadyForReview',
      {
        repo: getGitHubRuntimeRepoId(args.sourceContext, args.repoId ?? ''),
        prNumber: args.number,
        prRepo: args.prRepo ?? null
      },
      { timeoutMs: 30_000 }
    )
  } else {
    res = args.draft
      ? await window.api.gh.markPRDraft(localArgs)
      : await window.api.gh.markPRReadyForReview(localArgs)
  }
  if (!res.ok) {
    throw new Error(codeHostErrorText(res))
  }
  if (target.kind === 'environment') {
    notifyWorkItemDetailsMutation(
      {
        repoPath: args.repoPath ?? '',
        repoId: args.repoId ?? undefined,
        sourceContext: args.sourceContext,
        type: 'pr',
        number: args.number
      },
      { local: false }
    )
  }
}
