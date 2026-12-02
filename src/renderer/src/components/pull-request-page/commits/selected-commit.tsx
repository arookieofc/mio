import { useEffect, useState, type ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import type { GitHubPRCommit } from '../../../../../shared/github/work-items/work-item-types'
import type { GitHubPRCommitFiles } from '../../../../../shared/github/pull-requests/pull-request-types'
import { githubRepoIdentityKey } from '../../../../../shared/github/repositories/repository-identity-key'
import { getTaskSourceCacheScope } from '../../../../../shared/work-items/task-source-context'
import type { PRFilesCombinedDiffViewerProps } from '@/components/github/pr-file-diff-mapping'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import {
  getGitHubSourceRuntimeHost,
  getGitHubRuntimeRepoId
} from '@/lib/work-items/github/github-source-runtime-context'
import { ensureLocalRuntimeCapabilities } from '@/runtime/hosts/capabilities/local-runtime-capabilities'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { requireActiveEnvironmentOrNull } from '@/web/runtime/client/web-runtime-session'

type CommitFiles = Pick<
  Exclude<GitHubPRCommitFiles, { status: 'unavailable' }>,
  'files' | 'contentRepo'
> & {
  parentSha: string | null
  truncated: boolean
}
type CommitSource = Pick<
  PRFilesCombinedDiffViewerProps,
  'repoPath' | 'repoId' | 'sourceContext' | 'prRepo' | 'prNumber'
>
type SelectedCommitProps = CommitSource & {
  commit: GitHubPRCommit
  selector: ReactNode
  render: (result: CommitFiles) => ReactNode
}

const method = 'github.prCommitFiles'

async function readCommitFiles(
  { repoId, repoPath, sourceContext, prRepo, prNumber }: CommitSource,
  commitOid: string,
  environmentId: string | undefined,
  signal: AbortSignal
): Promise<CommitFiles> {
  if (!prRepo?.host || (!environmentId && isWebClientLocation())) {
    throw new Error('A repository host and runtime connection are required to load commit files.')
  }
  const id = getGitHubRuntimeRepoId(sourceContext, repoId)
  const params = { repo: id ? `id:${id}` : repoPath, prRepo, prNumber, commitOid }
  const requireCapability = (capabilities?: readonly string[] | null) => {
    if (!capabilities?.includes(method)) {
      throw new Error(`The runtime does not support ${method}.`)
    }
    return params
  }
  if (!environmentId) {
    requireCapability(await ensureLocalRuntimeCapabilities())
  }
  const result = await callRuntimeRpc<GitHubPRCommitFiles>(
    environmentId ? { kind: 'environment', environmentId } : { kind: 'local' },
    method,
    params,
    {
      signal,
      timeoutMs: 30_000,
      ...(environmentId && { paramsForStatus: (status) => requireCapability(status?.capabilities) })
    }
  )
  if (
    (result?.status !== 'ready' && result?.status !== 'truncated') ||
    !Array.isArray(result.files) ||
    !result.contentRepo?.owner ||
    !result.contentRepo.repo ||
    !(typeof result.parentOid === 'string'
      ? result.parentOid.length > 0
      : result.parentOid === null) ||
    (result.parentOid === null && result.files.some((file) => file.status !== 'added'))
  ) {
    throw new Error('The runtime did not return usable files for the selected commit.')
  }
  return {
    files: result.files,
    parentSha: result.parentOid,
    contentRepo: result.contentRepo,
    truncated: result.status === 'truncated'
  }
}

export function SelectedCommitFiles(props: SelectedCommitProps): React.JSX.Element {
  const { sourceContext, prRepo, repoPath, repoId, prNumber, commit } = props
  const environmentId =
    getGitHubSourceRuntimeHost(sourceContext)?.environmentId ??
    (isWebClientLocation() ? requireActiveEnvironmentOrNull()?.id : undefined)
  const key = JSON.stringify([
    environmentId,
    sourceContext && getTaskSourceCacheScope(sourceContext),
    repoPath,
    repoId,
    prRepo && githubRepoIdentityKey(prRepo),
    prNumber,
    commit.oid
  ])
  return <CommitFilesRead key={key} {...props} environmentId={environmentId} />
}

function CommitFilesRead(
  props: SelectedCommitProps & { environmentId?: string }
): React.JSX.Element {
  const t = useTranslate()
  const { commit, selector, render } = props
  // The key captures the read identity; fresh selector and render props never restart it.
  const [read] = useState(
    () => (signal: AbortSignal) => readCommitFiles(props, commit.oid, props.environmentId, signal)
  )
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<CommitFiles | 'error' | 'loading'>('loading')
  useEffect(() => {
    const controller = new AbortController()
    void read(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setResult(data)
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setResult('error')
        }
      }
    )
    return () => controller.abort()
  }, [attempt, read])

  const hostedLink = /^https?:\/\//i.test(commit.url) && URL.canParse(commit.url) && (
    <Button asChild size="sm" variant="ghost">
      <a
        href={commit.url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={openAppHttpLinkFromAnchor}
      >
        {t('auto.components.PullRequestPage.8ecda455a0', 'Open on GitHub')}
        <ExternalLink aria-hidden="true" />
      </a>
    </Button>
  )
  if (typeof result === 'object' && result.files.length > 0) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {result.truncated && (
          <div
            role="status"
            className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-1 text-xs text-muted-foreground"
          >
            {t('pullRequestCommits.partialFiles', 'Showing the first {{count}} changed files.', {
              count: result.files.length
            })}
            {hostedLink}
          </div>
        )}
        {render(result)}
      </div>
    )
  }
  const loading = result === 'loading'
  const failed = result === 'error' || (typeof result === 'object' && result.truncated)
  return (
    <>
      <div className="flex items-center border-b border-border px-3 py-1.5">{selector}</div>
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-xs text-muted-foreground">
        <p role="status" className="flex items-center gap-2">
          {loading && <LoadingSpinner className="size-4" />}
          {loading
            ? t('auto.components.right.sidebar.SourceControl.scopeLoadingFiles', 'Loading files…')
            : failed
              ? t(
                  'auto.components.PullRequestPage.filesUnavailable',
                  "Couldn't load changed files."
                )
              : t('auto.components.PullRequestPage.6ad2c1ab9c', 'No files changed.')}
        </p>
        {failed && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setResult('loading')
                setAttempt((previous) => previous + 1)
              }}
            >
              {t('auto.components.PullRequestPage.filesRetry', 'Retry')}
            </Button>
            {hostedLink}
          </div>
        )}
      </div>
    </>
  )
}
