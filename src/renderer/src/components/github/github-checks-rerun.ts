import type { Dispatch, SetStateAction } from 'react'
import { toast } from 'sonner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getGitHubRuntimeRepoId } from '@/lib/work-items/github/github-source-runtime-context'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import type { PRCheckDetail } from '../../../../shared/github/checks/check-types'
import type { GitHubChecksContextOwner } from './github-checks-tab-state'
import type { GitHubChecksRequestContext } from './github-checks-request-context'

export type GitHubChecksRerunContext = Omit<GitHubChecksRequestContext, 'setChecksState'> & {
  headSha: string | undefined
  committedChecksContextOwnerRef: { current: GitHubChecksContextOwner }
  setRerunningOwner: Dispatch<SetStateAction<GitHubChecksContextOwner | null>>
}

export async function rerunGitHubChecks(
  ctx: GitHubChecksRerunContext,
  failedOnly: boolean,
  rerunning: boolean,
  refresh: (expectedContextOwner: GitHubChecksContextOwner) => Promise<PRCheckDetail[] | null>,
  copy: { requested: (count: number) => string; failed: () => string }
): Promise<void> {
  if (!ctx.canUseChecksRepoContext || rerunning) {
    return
  }
  const rerunContextOwner = ctx.committedChecksContextOwnerRef.current
  ctx.setRerunningOwner(rerunContextOwner)
  try {
    const result = ctx.runtimeHost
      ? await callRuntimeRpc<Awaited<ReturnType<typeof window.api.gh.rerunPRChecks>>>(
          { kind: 'environment', environmentId: ctx.runtimeHost.environmentId },
          'github.rerunPRChecks',
          {
            repo: getGitHubRuntimeRepoId(
              ctx.sourceContext,
              ctx.repoId ?? ctx.itemRepoId ?? ctx.item.repoId
            ),
            prNumber: ctx.itemNumber ?? ctx.item.number,
            headSha: ctx.headSha,
            failedOnly,
            prRepo: ctx.prRepo
          },
          { timeoutMs: 30_000 }
        )
      : await window.api.gh.rerunPRChecks({
          repoPath: ctx.repoPath ?? '',
          repoId: ctx.repoId ?? undefined,
          sourceContext: ctx.sourceContext,
          prNumber: ctx.itemNumber ?? ctx.item.number,
          headSha: ctx.headSha,
          failedOnly,
          prRepo: ctx.prRepo
        })
    if (
      !ctx.mountedRef.current ||
      ctx.committedChecksContextOwnerRef.current !== rerunContextOwner
    ) {
      return
    }
    if (!result.ok) {
      toast.error(codeHostErrorText(result))
      return
    }
    toast.success(copy.requested(result.count))
    await refresh(rerunContextOwner)
  } catch (err) {
    if (
      ctx.mountedRef.current &&
      ctx.committedChecksContextOwnerRef.current === rerunContextOwner
    ) {
      toast.error(err instanceof Error ? err.message : copy.failed())
    }
  } finally {
    if (ctx.mountedRef.current) {
      ctx.setRerunningOwner((current) => (current === rerunContextOwner ? null : current))
    }
  }
}
