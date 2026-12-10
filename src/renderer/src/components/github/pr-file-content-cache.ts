import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import {
  getGitHubRuntimeRepoId,
  getGitHubSourceRuntimeHost
} from '@/lib/work-items/github/github-source-runtime-context'
import { githubRepoIdentityKey } from '../../../../shared/github/repositories/repository-identity-key'
import type { GitHubRepositoryIdentity } from '../../../../shared/github/repositories/repository-identity'
import type {
  GitHubPRFile,
  GitHubPRFileContents
} from '../../../../shared/github/pull-requests/pull-request-types'
import {
  type TaskSourceContext,
  getTaskSourceCacheScope
} from '../../../../shared/work-items/task-source-context'
import {
  PR_FILE_CONTENT_CACHE_MAX_BYTES,
  getRetainedPRFileContentsByteCount
} from './pr-file-content-size'

const PR_FILE_CONTENT_CACHE_MAX = 64
type PRFileContentCacheEntry = {
  value: Promise<GitHubPRFileContents> | GitHubPRFileContents
  byteCount: number
}
type PRFileContentRequestArgs = {
  repoPath: string
  repoId: string
  sourceContext?: TaskSourceContext | null
  prNumber: number
  prRepo?: GitHubRepositoryIdentity | null
  file: GitHubPRFile
  headSha: string
  baseSha: string
}

export function getPRFileContentCacheKey(args: PRFileContentRequestArgs): string {
  const repositoryKey = args.repoId ? `repo:${args.repoId}` : `path:${args.repoPath}`
  const sourceKey =
    args.sourceContext?.provider === 'github'
      ? `source:${getTaskSourceCacheScope(args.sourceContext)}`
      : 'source:local'
  return [
    repositoryKey,
    sourceKey,
    args.prNumber,
    args.prRepo ? githubRepoIdentityKey(args.prRepo) : '',
    args.file.path,
    args.file.oldPath ?? '',
    args.file.status,
    args.headSha,
    args.baseSha
  ].join('\0')
}

export function createPRFileContentCache() {
  const cache = new Map<string, PRFileContentCacheEntry>()
  let cacheBytes = 0

  function remove(key: string): void {
    cacheBytes -= cache.get(key)?.byteCount ?? 0
    cache.delete(key)
  }

  function touch(key: string, value: PRFileContentCacheEntry['value']): void {
    const byteCount = value instanceof Promise ? 0 : getRetainedPRFileContentsByteCount(value)
    remove(key)
    if (byteCount === null) {
      return
    }
    cache.set(key, { value, byteCount })
    cacheBytes += byteCount
    while (cache.size > PR_FILE_CONTENT_CACHE_MAX || cacheBytes > PR_FILE_CONTENT_CACHE_MAX_BYTES) {
      const oldest = cache.keys().next().value
      if (oldest === undefined) {
        break
      }
      remove(oldest)
    }
  }

  function evictPRFileContentRequest(
    args: PRFileContentRequestArgs,
    request: Promise<GitHubPRFileContents>
  ): void {
    const key = getPRFileContentCacheKey(args)
    if (cache.get(key)?.value === request) {
      remove(key)
    }
  }

  function loadPRFileContents(args: PRFileContentRequestArgs): Promise<GitHubPRFileContents> {
    const cacheKey = getPRFileContentCacheKey(args)
    const cached = cache.get(cacheKey)
    if (cached) {
      touch(cacheKey, cached.value)
      return Promise.resolve(cached.value)
    }
    const runtimeHost = getGitHubSourceRuntimeHost(args.sourceContext)
    const fileArgs = {
      prNumber: args.prNumber,
      prRepo: args.prRepo ?? null,
      path: args.file.path,
      oldPath: args.file.oldPath,
      status: args.file.status,
      headSha: args.headSha,
      baseSha: args.baseSha
    }
    const request = (
      runtimeHost
        ? callRuntimeRpc<GitHubPRFileContents>(
            { kind: 'environment', environmentId: runtimeHost.environmentId },
            'github.prFileContents',
            { repo: getGitHubRuntimeRepoId(args.sourceContext, args.repoId), ...fileArgs },
            { timeoutMs: 30_000 }
          )
        : window.api.gh.prFileContents({
            repoPath: args.repoPath,
            repoId: args.repoId,
            sourceContext: args.sourceContext,
            ...fileArgs
          })
    )
      .then((contents) => {
        if (cache.get(cacheKey)?.value === request) {
          touch(cacheKey, contents)
        }
        return contents
      })
      .catch((error) => {
        if (cache.get(cacheKey)?.value === request) {
          remove(cacheKey)
        }
        throw error
      })
    touch(cacheKey, request)
    return request
  }

  return { loadPRFileContents, evictPRFileContentRequest }
}
