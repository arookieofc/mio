import { getGitHubRuntimeRepoId } from '@/lib/work-items/github/github-source-runtime-context'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { forgeCredentialTarget } from '@/runtime/source-control/forge/forge-credential-target'
import type { GithubPullRequestApi } from '../../../../../shared/desktop-api/api/github/github-pull-request-api'
import type { GitHubPRCommitFiles } from '../../../../../shared/github/pull-requests/pull-request-types'
import { hasRuntimeRpcErrorCode } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { requireActiveEnvironment } from '../../runtime/client/web-runtime-session'
import { isTauriNativeHost } from '../../tauri-native-host'
import { getTauriRuntimeEnvironmentId } from '../../tauri-runtime-startup'
import { GITHUB_WEB_RPC_METHODS } from './web-github-routes'

export const readWebGitHubPRCommitFiles: GithubPullRequestApi['prCommitFiles'] = async (args) => {
  const owner = forgeCredentialTarget(args)
  const environmentId =
    owner.kind === 'environment'
      ? owner.environmentId
      : isTauriNativeHost()
        ? getTauriRuntimeEnvironmentId()
        : requireActiveEnvironment().id
  if (!environmentId) {
    return { status: 'unavailable', files: [] }
  }
  const repoId = getGitHubRuntimeRepoId(args.sourceContext, args.repoId)
  try {
    return await callRuntimeRpc<GitHubPRCommitFiles>(
      { kind: 'environment', environmentId },
      GITHUB_WEB_RPC_METHODS.prCommitFiles,
      {
        repo: repoId ? `id:${repoId}` : args.repoPath,
        prRepo: args.prRepo,
        prNumber: args.prNumber,
        commitOid: args.commitOid
      }
    )
  } catch (error) {
    if (
      hasRuntimeRpcErrorCode(error, 'method_not_found') ||
      hasRuntimeRpcErrorCode(error, 'forbidden')
    ) {
      return { status: 'unavailable', files: [] }
    }
    throw error
  }
}
