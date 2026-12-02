import {
  withGitHubRepoExecution,
  ghRepoExecOptions,
  githubRepoContext,
  type LocalGitExecOptions
} from '../../repositories/github-repository-identity'
import type {
  GitHubPRFile,
  GitHubPRFileContents
} from '../../../../shared/github/pull-requests/pull-request-types'
import { acquire, release } from '../../execution/github-operation-slots'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'

import { githubHostExecOptions } from '../../repositories/github-repository-host'
import { resolveGitHubRepoExecution } from '../../repositories/github-api-repository'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../../shared/github/repositories/repository-identity'
import { isMaxBufferOverflowError } from '../../../git/command-runner/process-capture/max-buffer-overflow'
import { extractExecError } from '../../../git/command-runner/process-capture/exec-error'
import { noteRepositoryRateLimitSpend, repositoryRateLimitGuard } from '../../api/rate-limit'
import { codeHostFailureText } from '../../../../shared/source-control/code-host-failure-copy'

const GITHUB_RAW_CONTENT_MAX_BUFFER_BYTES = 8 * 1024 * 1024

class GitHubFileContentUnavailableError extends Error {}

type FileContent = { content: string; isBinary: boolean; tooLarge?: boolean }
const absentSide: FileContent = { content: '', isBinary: false }

function encodeGitHubContentPath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

async function fetchContentAtRef(args: {
  repoPath: string
  connectionId?: string | null
  localGitOptions?: LocalGitExecOptions
  ownerRepo: GitHubApiRepository
  path: string
  ref: string
}): Promise<FileContent> {
  const ghOptions = {
    ...ghRepoExecOptions(githubRepoContext(args.repoPath, args.connectionId, args.localGitOptions)),
    ...githubHostExecOptions(args.ownerRepo),
    maxBuffer: GITHUB_RAW_CONTENT_MAX_BUFFER_BYTES
  }
  if (repositoryRateLimitGuard(args.ownerRepo, 'core', ghOptions).blocked) {
    throw new GitHubFileContentUnavailableError(codeHostFailureText('github.rateLimited'))
  }
  try {
    noteRepositoryRateLimitSpend(args.ownerRepo, 'core', 1, ghOptions)
    const { stdout } = await ghExecFileAsync(
      [
        'api',
        '--cache',
        '300s',
        '-H',
        'Accept: application/vnd.github.raw',
        `repos/${args.ownerRepo.owner}/${args.ownerRepo.repo}/contents/${encodeGitHubContentPath(args.path)}?ref=${encodeURIComponent(args.ref)}`
      ],
      ghOptions
    )
    const sample = stdout.slice(0, 2048)
    if (sample.includes('\u0000')) {
      return { content: '', isBinary: true }
    }
    return { content: stdout, isBinary: false }
  } catch (error) {
    if (isMaxBufferOverflowError(error)) {
      return { content: '', isBinary: false, tooLarge: true }
    }
    const detail = extractExecError(error).stderr.trim()
    throw new GitHubFileContentUnavailableError(
      `Could not read ${args.path} at ${args.ref} from GitHub.${detail ? ` ${detail}` : ''}`,
      { cause: error }
    )
  }
}

export async function getPRFileContents(args: {
  repoPath: string
  connectionId?: string | null
  localGitOptions?: LocalGitExecOptions
  prRepo?: GitHubApiRepository | null
  prNumber: number
  path: string
  oldPath?: string
  status: GitHubPRFile['status']
  headSha: string
  baseSha: string
}): Promise<GitHubPRFileContents> {
  return withGitHubRepoExecution(
    args.repoPath,
    args.connectionId,
    args.localGitOptions ?? {},
    async () => {
      const { ownerRepo } = await resolveGitHubRepoExecution(
        args.repoPath,
        args.prRepo,
        args.connectionId,
        args.localGitOptions
      )
      if (!ownerRepo) {
        throw new GitHubFileContentUnavailableError(codeHostFailureText('github.repoUnresolved'))
      }

      await acquire()
      try {
        const needsOriginal = args.status !== 'added'
        const needsModified = args.status !== 'removed'
        const originalPath = args.oldPath ?? args.path
        // Hold the slot until both reads finish, even when one side fails.
        const [original, modified] = await Promise.allSettled([
          needsOriginal
            ? fetchContentAtRef({
                repoPath: args.repoPath,
                connectionId: args.connectionId,
                localGitOptions: args.localGitOptions,
                ownerRepo,
                path: originalPath,
                ref: args.baseSha
              })
            : absentSide,
          needsModified
            ? fetchContentAtRef({
                repoPath: args.repoPath,
                connectionId: args.connectionId,
                localGitOptions: args.localGitOptions,
                ownerRepo,
                path: args.path,
                ref: args.headSha
              })
            : absentSide
        ])
        if (original.status === 'rejected') {
          throw original.reason
        }
        if (modified.status === 'rejected') {
          throw modified.reason
        }
        return {
          original: original.value.content,
          modified: modified.value.content,
          originalIsBinary: original.value.isBinary,
          modifiedIsBinary: modified.value.isBinary,
          originalTooLarge: original.value.tooLarge,
          modifiedTooLarge: modified.value.tooLarge
        }
      } finally {
        release()
      }
    }
  )
}
